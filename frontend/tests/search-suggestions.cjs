// Export a Playwright page fixture. All Supabase requests are intercepted; no cloud writes.
module.exports = async function run(page) {
  page.setDefaultTimeout(6000)
  const origin = 'http://localhost:5173'
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const user = { id: 'suggestion-regression', loginName: 'search@fixture.invalid', displayName: 'Người kiểm thử', role: 'Viewer', mustChangePassword: false }
  const requests = []
  const errors = []
  const release = []
  let gatesReadyResolve
  const gatesReady = new Promise(resolve => { gatesReadyResolve = resolve })
  let stage = 'initial debounce'
  const onError = error => errors.push(error.message)
  page.on('pageerror', onError)
  await page.unrouteAll({ behavior: 'wait' })
  await page.context().unrouteAll({ behavior: 'wait' })
  await page.context().route('https://*.supabase.co/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const api = url.pathname.split('/functions/v1/api/')[1]
    const json = body => route.fulfill({ status: 200, json: body, headers: { 'Access-Control-Allow-Origin': origin } })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'apikey,authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    } })
    if (url.pathname === '/auth/v1/token') return json({ access_token: 'fixture-only', refresh_token: 'fixture-refresh', expires_in: 3600 })
    if (api === 'auth/me') return json(user)
    if (api === 'catalog') return json({ products: [], modules: [], tags: [], publishers: [] })
    if (api === 'articles') return json({ items: [], total: 0, page: 1, pageSize: 20 })
    if (api === 'search') {
      const q = url.searchParams.get('q')
      requests.push(q)
      if (q === 'đang tải') await new Promise(resolve => {
        release.push(resolve)
        if (release.length >= 2) gatesReadyResolve()
      })
      const result = { results: q === 'không kết quả' ? [] : [{ code: 123, url: '/articles/123', title: 'Gợi ý: ' + q, descriptionSnippet: 'Dữ liệu mô phỏng', publishedByDisplayName: user.displayName }], directArticle: null, codeLookupStatus: null, nextCursor: null }
      // An obsolete request may already have been aborted by the component.
      await json(result).catch(() => {})
      return
    }
    return route.fulfill({ status: 501, json: { title: 'Unexpected fixture endpoint' } })
  })
  try {
    await page.goto(origin)
    await page.locator('input[type="email"], input[role="combobox"]').first().waitFor()
    if (await page.getByLabel('Email', { exact: true }).isVisible()) {
      await page.getByLabel('Email', { exact: true }).fill(user.loginName)
      await page.getByLabel('Mật khẩu', { exact: true }).fill('Fixture-only-password-123!')
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    }
    const input = page.getByRole('combobox', { name: 'Nhập mã bài, triệu chứng hoặc mã lỗi', exact: true })
    await input.waitFor()
    await page.clock.install({ time: new Date('2026-12-20T00:00:00Z') })
    await page.clock.pauseAt(new Date('2026-12-20T00:00:01Z'))
    const responseFor = query => page.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname.endsWith('/api/search') && url.searchParams.get('q') === query
    })
    const optionFor = query => page.getByRole('option').filter({ hasText: 'Gợi ý: ' + query })

    await input.fill('không lưu')
    await page.getByRole('status', { name: 'Đang tìm gợi ý' }).waitFor()
    await page.clock.runFor(199)
    assert(requests.length === 0, 'No suggestion request before 200 ms')
    const first = responseFor('không lưu')
    await page.clock.runFor(1)
    await first
    await optionFor('không lưu').waitFor()
    assert(requests.length === 1, 'One suggestion request at 200 ms')

    // Every raw edit restarts debounce, including whitespace trimmed out of the API query.
    stage = 'space during debounce'
    await input.fill('không đăng nhập')
    await page.getByRole('status', { name: 'Đang tìm gợi ý' }).waitFor()
    await page.clock.runFor(100)
    await input.fill('không đăng nhập ')
    await page.getByRole('status', { name: 'Đang tìm gợi ý' }).waitFor()
    await page.clock.runFor(199)
    assert(requests.length === 1, 'Trailing space restarts the 200 ms wait')
    const trailing = responseFor('không đăng nhập')
    await page.clock.runFor(1)
    await trailing
    await optionFor('không đăng nhập').waitFor()
    assert(await page.getByRole('status', { name: 'Đang tìm gợi ý' }).count() === 0, 'Loading finishes after a trailing space')

    // Whitespace edits after results can reuse the normalized-query cache without blanking UI.
    stage = 'cached whitespace'
    const cachedCount = requests.length
    await input.fill('  không đăng nhập  ')
    await optionFor('không đăng nhập').waitFor()
    await page.clock.runFor(200)
    assert(requests.length === cachedCount, 'Whitespace-only edits preserve cache reuse')
    assert(await page.getByRole('status', { name: 'Đang tìm gợi ý' }).count() === 0, 'Cached results never leave a skeleton behind')

    // A whitespace edit while fetch is in flight must start a replacement request and settle.
    stage = 'space during fetch'
    await input.fill('đang tải')
    await page.getByRole('status', { name: 'Đang tìm gợi ý' }).waitFor()
    const started = page.waitForRequest(request => new URL(request.url()).searchParams.get('q') === 'đang tải')
    await page.clock.runFor(200)
    await started
    await input.fill('đang tải ')
    await page.getByRole('status', { name: 'Đang tìm gợi ý' }).waitFor()
    const replacement = page.waitForRequest(request => new URL(request.url()).searchParams.get('q') === 'đang tải')
    await page.clock.runFor(200)
    await replacement
    await gatesReady
    const settled = responseFor('đang tải')
    release.splice(0).forEach(resolve => resolve())
    await settled
    await optionFor('đang tải').waitFor()
    assert(await page.getByRole('status', { name: 'Đang tìm gợi ý' }).count() === 0, 'Replacement request clears loading')

    stage = 'empty results'
    await input.fill('không kết quả ')
    await page.getByRole('status', { name: 'Đang tìm gợi ý' }).waitFor()
    const empty = responseFor('không kết quả')
    await page.clock.runFor(200)
    await empty
    await page.getByText('Chưa có gợi ý phù hợp. Nhấn Tra cứu để tìm đầy đủ.', { exact: true }).waitFor()
    assert(await page.getByRole('status', { name: 'Đang tìm gợi ý' }).count() === 0, 'Empty results also clear loading')
    assert(errors.length === 0, 'No browser runtime errors: ' + errors.join('; '))
    return { passed: true, checks: ['200 ms boundary', 'space during debounce', 'leading/trailing spaces with cached results', 'space during in-flight fetch', 'empty response clears loading'], requests: requests.length }
  } catch (error) {
    throw new Error(stage + ': ' + error.message + '; requests=' + JSON.stringify(requests))
  } finally {
    release.splice(0).forEach(resolve => resolve())
    await page.clock.resume().catch(() => {})
    await page.unrouteAll({ behavior: 'wait' })
    await page.context().unrouteAll({ behavior: 'wait' })
    page.off('pageerror', onError)
    await page.goto('about:blank')
  }
}
