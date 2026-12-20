// Playwright-page fixture check for restored UI. All Supabase traffic is intercepted.
// Invoke via the browser tool; no real users, passwords or cloud mutations.
module.exports = async function run(page) {
  const assert = {
    ok(value, message = 'Expected a truthy value') { if (!value) throw new Error(message) },
    equal(actual, expected) { if (actual !== expected) throw new Error(`Expected ${expected}, received ${actual}`) },
    deepEqual(actual, expected) { if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Values differ: ' + JSON.stringify({ actual, expected })) },
  }
  const origin = 'http://127.0.0.1:5174'
  const png = await (await page.request.get(origin + '/samples/don-hang.png')).body()
  const user = { id: 'ui-admin', loginName: 'admin@ui.invalid', displayName: 'Admin kiểm thử', role: 'Admin', mustChangePassword: false }
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nội dung kiểm thử giao diện.' }] }] }
  const id = code => 'a0000000-0000-4000-8000-' + String(code).padStart(12, '0')
  const items = [
    { code: 1000, title: 'Không lưu được đơn hàng', state: 'published', hasDraft: false, pinnedAt: new Date().toISOString() },
    { code: 1001, title: 'Bài không có ảnh', state: 'draft', hasDraft: true, pinnedAt: null },
    { code: 1002, title: 'Quy trình lưu đơn cũ', state: 'archived', hasDraft: false, pinnedAt: null },
    { code: 1003, title: 'Ảnh đang tạm gián đoạn', state: 'published', hasDraft: false, pinnedAt: null },
    { code: 1004, title: 'Bản nháp có ảnh', state: 'draft', hasDraft: true, pinnedAt: null },
  ].map(item => ({ ...item, articleVersion: 'AAAAAAAAAAE=' }))
  const card = item => ({ ...item, url: '/articles/' + item.code, descriptionSnippet: 'Hướng dẫn đối chiếu chứng từ và chuyển thông tin cho kỹ thuật.', publishedByDisplayName: user.displayName, publishedAt: new Date().toISOString() })
  const detail = code => ({ ...card(items.find(item => item.code === code)), product: null, module: null, tags: [], errorCodes: [], revisionId: id(code), revisionNumber: 1,
    descriptionDoc: doc, resolutionDoc: doc, attachments: [{ mime: 'image/png', name: 'Ảnh minh họa.png', section: 'description', caption: null, contentUrl: '/api/v1/files/' + id(code) + '/content' }] })
  const editor = code => {
    const item = items.find(item => item.code === code)
    return { ...item, currentPublishedRevisionId: item.state === 'draft' ? null : id(code), currentPublicSummary: item.state === 'published' ? card(item) : null,
      draft: item.hasDraft ? { id: id(code), title: item.title, descriptionDoc: doc, resolutionDoc: doc, richTextVersion: 1, draftVersion: 'AAAAAAAAAAE=',
        metadata: { productId: null, moduleId: null, tagIds: [], appliedVersions: null, errorCodes: [], alternativePhrases: [] },
        attachmentRefs: code === 1004 ? [{ attachmentId: id(code), mime: 'image/png', name: 'Ảnh nháp.png', section: 'description', position: 0, caption: null }] : [] } : null }
  }
  const requests = []
  const errors = []
  const pageError = error => errors.push(error.message)
  page.on('pageerror', pageError)
  await page.unrouteAll({ behavior: 'wait' })
  await page.route('https://*.supabase.co/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const api = url.pathname.split('/functions/v1/api/')[1]
    requests.push({ api, method: request.method(), bearer: request.headers().authorization === 'Bearer ui-test-session' })
    const json = (body, status = 200) => route.fulfill({ status, json: body, headers: { 'Access-Control-Allow-Origin': origin } })
    if (url.pathname === '/auth/v1/token') return json({ access_token: 'ui-test-session', refresh_token: 'ui-test-refresh', expires_in: 3600 })
    if (url.pathname.startsWith('/auth/v1/logout') || api === 'auth/logout') return route.fulfill({ status: 204 })
    if (api === 'auth/me') return json(user)
    if (api === 'catalog') return json({ products: [], modules: [], tags: [], publishers: [] })
    if (api === 'admin/articles') {
      const filtered = items.filter(item => (!url.searchParams.get('state') || item.state === url.searchParams.get('state'))
        && (!url.searchParams.get('q') || item.title.includes(url.searchParams.get('q'))))
      return json({ items: filtered, total: filtered.length, page: 1, pageSize: 20 })
    }
    if (/^admin\/articles\/\d+\/(pin|unpin)$/.test(api)) {
      const item = items.find(item => item.code === Number(api.split('/')[2]))
      item.pinnedAt = api.endsWith('/unpin') ? null : new Date().toISOString()
      item.articleVersion = item.articleVersion === 'AAAAAAAAAAE=' ? 'AAAAAAAAAAI=' : 'AAAAAAAAAAM='
      return json(item)
    }
    if (/^admin\/articles\/\d+\/revisions\//.test(api)) return json(detail(Number(api.split('/')[2])))
    if (/^admin\/articles\/\d+$/.test(api)) return json(editor(Number(api.split('/')[2])))
    if (api === 'articles') {
      const published = items.filter(item => item.state === 'published' && (!url.searchParams.get('pinnedOnly') || item.pinnedAt))
      return json({ items: published.map(card), total: published.length, page: 1, pageSize: 20 })
    }
    if (/^articles\/\d+$/.test(api)) return json(detail(Number(api.split('/')[1])))
    if (api === 'search') return json({ results: items.filter(item => item.state === 'published').map(card), directArticle: null, nextCursor: null, codeLookupStatus: null })
    if (api?.startsWith('files/')) {
      if (api.includes(id(1003))) return json({ title: 'storage_unavailable' }, 503)
      return route.fulfill({ body: png, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': origin } })
    }
    return json({ title: 'Unmodeled UI fixture call' }, 501)
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(origin)
  await page.getByLabel('Email', { exact: true }).fill(user.loginName)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('UI-fixture-only-123!')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.article-cover img')?.naturalWidth > 0)
  assert.ok(await page.locator('.public-article-link.article-card-with-cover').count() > 0)

  await page.evaluate(() => { window.location.hash = '#/search?q=luu%20don' })
  await page.getByRole('heading', { name: 'Kết quả tra cứu', exact: true }).waitFor()
  await page.waitForFunction(() => document.querySelector('.article-cover img')?.naturalWidth > 0)
  assert.equal(await page.locator('.article-card-with-cover').count(), 2)
  assert.equal(await page.locator('.article-cover svg').count(), 1) // failed image stays usable

  await page.getByRole('link', { name: 'Quản lý bài viết', exact: true }).click()
  const table = page.getByRole('table', { name: 'Danh sách quản lý bài viết' })
  await table.waitFor()
  await page.waitForFunction(() => document.querySelectorAll('table .article-cover img').length === 3
    && [...document.querySelectorAll('table .article-cover img')].every(image => image.naturalWidth > 0))
  assert.equal(await table.getByRole('row').count(), 6)
  assert.deepEqual(await table.locator('th').allTextContents(), ['Ảnh', 'Mã bài', 'Tiêu đề', 'Trạng thái', 'Thao tác'])
  await page.screenshot({ path: 'N:/VACOM/social/mini-social/.playwright-mcp/ui-restored-admin-1440.png', fullPage: true })
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 1000 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Page overflows at ' + width)
  }
  await page.screenshot({ path: 'N:/VACOM/social/mini-social/.playwright-mcp/ui-restored-admin-1280.png', fullPage: true })
  await table.getByRole('row').filter({ hasText: 'Không lưu được đơn hàng' }).getByText('Thao tác khác', {exact:true}).click()
  await table.getByRole('row').filter({ hasText: 'Không lưu được đơn hàng' }).getByRole('button', { name: 'Bỏ ghim', exact: true }).click()
  await table.getByRole('row').filter({ hasText: 'Không lưu được đơn hàng' }).getByText('Thao tác khác', {exact:true}).click()
  await table.getByRole('row').filter({ hasText: 'Không lưu được đơn hàng' }).getByRole('button', { name: 'Ghim', exact: true }).waitFor()
  await page.locator('.article-list-filters select').first().selectOption('draft')
  await page.waitForFunction(() => document.querySelectorAll('.article-admin-table tbody tr').length === 2)
  await table.getByRole('link', { name: 'Mở nháp bài 1001', exact: true }).waitFor()
  assert.equal(await table.getByRole('row').count(), 3)
  await table.getByRole('link', { name: 'Mở nháp bài 1001', exact: true }).click()
  await page.getByRole('heading', { name: 'Soạn bài 1001', exact: true }).waitFor()
  await page.goBack()
  await table.waitFor()
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await page.getByRole('heading', { name: 'Đăng nhập', exact: true }).waitFor()
  assert.equal(await page.locator('.article-cover img').count(), 0)
  assert.ok(requests.some(request => request.api?.startsWith('files/')))
  assert.ok(requests.filter(request => request.api?.startsWith('files/')).every(request => request.bearer))
  assert.deepEqual(errors, [])
  page.off('pageerror', pageError)
  return { result: 'PASS', checks: ['home/search covers', 'admin table', 'draft and archived images', 'broken/no image fallback', 'pin and filters', 'open editor', '1440/1280 layout', 'logout clears covers', 'bearer file requests'], requests: requests.length }
}
