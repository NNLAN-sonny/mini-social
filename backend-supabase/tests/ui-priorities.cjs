// UI regression check against Supabase-shaped fixtures. No cloud writes.
// Build with VITE_BASE_PATH=/mini-social/ and preview on 127.0.0.1:5175 first.
module.exports = async function run(page) {
  const check = (value, message) => { if (!value) throw new Error(message) }
  const origin = 'http://127.0.0.1:5175'
  const home = origin + '/mini-social/'
  const user = { id: 'audit-admin', loginName: 'admin@ui.invalid', displayName: 'Admin kiểm thử', role: 'Admin', mustChangePassword: false }
  const account = { ...user, isActive: true, createdAt: new Date().toISOString(), rowVersion: 'AAAAAAAAAAE=', temporaryPasswordExpiresAt: null, lockoutUntil: null }
  const viewer = { ...account, id: 'audit-viewer', loginName: 'viewer@ui.invalid', displayName: 'Người xem thử', role: 'Viewer', mustChangePassword: true }
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Đối chiếu mã đơn và trạng thái trước khi tiếp tục.' }] }] }
  const old = new Date(Date.now() - 100 * 86400000).toISOString()
  const current = new Date().toISOString()
  const revision = { code: 1000, title: 'Không lưu được đơn hàng', url: '/articles/1000', descriptionSnippet: 'Hướng dẫn kiểm tra đơn hàng.',
    publishedAt: old, publishedByDisplayName: user.displayName, verifiedAt: old, pinnedAt: current, revisionId: 'a0000000-0000-4000-8000-000000000001', revisionNumber: 1,
    product: null, module: null, tags: [], appliedVersions: null, errorCodes: ['E101'], attachments: [], descriptionDoc: doc, resolutionDoc: doc }
  const password = 'Fixture-Temporary-123!'
  let created = false
  let creates = 0
  const errors = []
  const onError = error => errors.push(error.message)
  page.on('pageerror', onError)
  await page.unrouteAll({ behavior: 'wait' })
  await page.context().unrouteAll({ behavior: 'wait' })
  await page.context().addInitScript(() => {
    window.__uiCopies = []
    window.__uiCopyFails = false
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => {
      if (window.__uiCopyFails) throw new Error('Clipboard denied in fixture')
      window.__uiCopies.push(value)
    } } })
  })
  await page.context().route('https://*.supabase.co/**', async route => {
    const request = route.request(), url = new URL(request.url())
    const api = url.pathname.split('/functions/v1/api/')[1]
    const json = (value, status = 200) => route.fulfill({ status, json: value, headers: { 'Access-Control-Allow-Origin': origin } })
    if (url.pathname === '/auth/v1/token') return json({ access_token: 'ui-fixture-token', refresh_token: 'ui-fixture-refresh', expires_in: 3600 })
    if (api === 'auth/me') return json(user)
    if (api === 'catalog') return json({ products: [], modules: [], tags: [], publishers: [] })
    if (api?.startsWith('admin/catalog/') || api === 'admin/search-aliases') return json({ items: [], total: 0, page: 1, pageSize: 100 })
    if (api === 'admin/users' && request.method() === 'POST') {
      created = true; creates++
      return json({ account: viewer, temporaryPassword: password, expiresAt: new Date(Date.now() + 86400000).toISOString() }, 201)
    }
    if (api === 'admin/users') return json({ items: created ? [viewer, account] : [account], total: created ? 2 : 1, page: 1, pageSize: 20 })
    if (api === 'admin/articles/1000/revisions') return json({ items: [revision], total: 1, page: 1, pageSize: 20 })
    if (api?.startsWith('admin/articles/1000/revisions/')) return json(revision)
    if (api === 'admin/articles/1000') return json({ code: 1000, state: 'published', articleVersion: 'AAAAAAAAAAE=', currentPublishedRevisionId: revision.revisionId,
      currentPublicSummary: revision, draft: { id: 'draft', draftVersion: 'AAAAAAAAAAE=', title: revision.title, descriptionDoc: doc, resolutionDoc: doc, richTextVersion: 1,
        metadata: { productId: null, moduleId: null, tagIds: [], appliedVersions: null, errorCodes: [], alternativePhrases: [] }, attachmentRefs: [] } })
    if (api === 'articles/1000') return json(revision)
    if (api === 'articles/1001') return json({ ...revision, code: 1001, title: 'Hướng dẫn mới', verifiedAt: current, pinnedAt: null })
    if (api === 'articles/1002') return json({ ...revision, code: 1002, title: 'Hướng dẫn chưa ghi ngày xác minh', verifiedAt: null, pinnedAt: null })
    if (api === 'articles') return json({ items: [revision], total: 1, page: 1, pageSize: 20 })
    return json({ title: 'Unmodeled UI request' }, 501)
  })
  async function login(target) {
    await target.getByLabel('Email', { exact: true }).fill(user.loginName)
    await target.getByLabel('Mật khẩu', { exact: true }).fill('UI-fixture-123!')
    await target.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(home)
  await login(page)
  await page.getByRole('link', { name: 'Quản lý tài khoản', exact: true }).click()
  await page.getByRole('button', { name: 'Cấp tài khoản', exact: true }).click()
  await page.getByLabel('Tên hiển thị', { exact: true }).fill(viewer.displayName)
  await page.getByLabel('Email', { exact: true }).fill(viewer.loginName)
  await page.getByRole('radio', { name: 'Viewer', exact: true }).check()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận cấp tài khoản', exact: true }).click()
  const field = page.getByRole('textbox', { name: 'Mật khẩu tạm', exact: true })
  await field.waitFor()
  check(await field.inputValue() === password, 'Temporary password must remain visible after create')
  check(creates === 1, 'Account should be created once')
  await page.getByRole('button', { name: 'Sao chép mật khẩu', exact: true }).click()
  await page.getByRole('button', { name: 'Đã sao chép', exact: true }).waitFor()
  await page.evaluate(() => { window.__uiCopyFails = true })
  await page.getByRole('button', { name: 'Đã sao chép', exact: true }).click()
  await page.getByText('Không thể sao chép tự động. Mật khẩu đã được chọn, nhấn Ctrl+C để sao chép.').waitFor()
  await page.screenshot({ path: 'N:/VACOM/social/mini-social/.playwright-mcp/ui-priorities-account.png', fullPage: true })
  await page.getByRole('button', { name: 'Đóng', exact: true }).click()
  check(await page.getByRole('textbox', { name: 'Mật khẩu tạm', exact: true }).count() === 0, 'Closed dialog must discard password')

  await page.evaluate(() => { location.hash = '#/admin/articles/1000' })
  await page.getByRole('heading', { name: 'Soạn bài 1000', exact: true }).waitFor()
  await page.getByText('Thông tin bổ sung', { exact: true }).click()
  await page.getByRole('button', { name: 'Gắn nhãn', exact: true }).click()
  const tagsLink = page.getByRole('link', { name: 'Mở quản lý nhãn ở tab mới', exact: true })
  check((await tagsLink.getAttribute('href')) === '#/admin/catalog?tab=tags', 'Tag link must use hash routing')
  const popupPromise = page.context().waitForEvent('page')
  await tagsLink.click()
  const popup = await popupPromise
  await popup.waitForLoadState()
  await login(popup)
  await popup.getByRole('heading', { name: 'Nhãn', exact: true }).waitFor()
  check(popup.url().includes('/mini-social/#/admin/catalog?tab=tags'), 'Tag link must retain Pages base and selected tab')
  await popup.getByRole('button', { name: 'Sản phẩm', exact: true }).click()
  check(popup.url().endsWith('tab=products'), 'Tab selection must update URL')
  await popup.close()

  await page.evaluate(() => { location.hash = '#/articles/1000' })
  await page.getByRole('heading', { name: revision.title, exact: true }).waitFor()
  await page.getByText(/Hướng dẫn này đã quá 90 ngày/).waitFor()
  await page.getByRole('link', { name: /Bài đang được ghim/ }).waitFor()
  await page.getByText(/Đã xác minh nội dung:/).waitFor()
  await page.evaluate(() => { window.__uiCopyFails = false })
  await page.getByRole('button', { name: 'Sao chép mã', exact: true }).click()
  await page.getByText('Đã sao chép mã bài.', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Sao chép liên kết', exact: true }).click()
  await page.getByText('Đã sao chép liên kết.', { exact: true }).waitFor()
  check(await page.evaluate(() => window.__uiCopies.at(-1)) === home + '#/articles/1000', 'Copied link must retain Pages base and hash')
  await page.evaluate(() => { window.__uiCopyFails = true })
  await page.getByRole('button', { name: 'Sao chép liên kết', exact: true }).click()
  check(await page.getByRole('textbox', { name: 'Liên kết để sao chép', exact: true }).inputValue() === home + '#/articles/1000', 'Clipboard fallback must expose selectable link')
  await page.screenshot({ path: 'N:/VACOM/social/mini-social/.playwright-mcp/ui-priorities-reader-1440.png', fullPage: true })
  await page.setViewportSize({ width: 1280, height: 1000 })
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Reader must fit 1280px')
  await page.screenshot({ path: 'N:/VACOM/social/mini-social/.playwright-mcp/ui-priorities-reader-1280.png', fullPage: true })
  await page.getByRole('link', { name: /Bài đang được ghim/ }).click()
  await page.getByRole('heading', { name: 'Sự cố đang diễn ra', exact: true }).waitFor()
  await page.evaluate(() => { location.hash = '#/articles/1001' })
  await page.getByRole('heading', { name: 'Hướng dẫn mới', exact: true }).waitFor()
  check(await page.getByText(/đã quá 90 ngày/).count() === 0, 'Recent verification must not show stale warning')
  check(await page.getByRole('link', { name: /Bài đang được ghim/ }).count() === 0, 'Unpinned article must not show incident status')
  await page.evaluate(() => { location.hash = '#/articles/1002' })
  await page.getByText('Chưa có thông tin xác minh nội dung.', { exact: true }).waitFor()
  await page.evaluate(() => { location.hash = '#/admin/articles/1000/history/1' })
  await page.getByText('Đang xem phiên bản lịch sử.', { exact: false }).waitFor()
  check(await page.getByRole('button', { name: 'Sao chép liên kết', exact: true }).count() === 0, 'Historical snapshot must not copy a current-article link as its own')
  check(await page.getByRole('link', { name: /Bài đang được ghim/ }).count() === 0, 'Historical revision must not present current incident state')
  check(errors.length === 0, 'Runtime errors: ' + errors.join('; '))
  page.off('pageerror', onError)
  return { result: 'PASS', checks: ['password reveal and clipboard fallback', 'password cleared on close', 'new-tab tags link on Pages base', 'tab query selection', 'copy code/link and fallback', 'verified/review/pin states', 'history distinction', '1440/1280 layout'] }
}
