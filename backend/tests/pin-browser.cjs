const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const origin = process.env.TEST_UI
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname))

async function login(context, loginName) {
  assert(loginName?.endsWith('@seed.example.invalid'))
  const token = await (await context.request.get('/api/v1/auth/csrf')).json()
  const response = await context.request.post('/api/v1/auth/login', {
    headers: {[token.headerName]:token.token}, data: {loginName,password:process.env.TEST_PASSWORD}
  })
  assert.equal(response.status(),200)
}

async function run() {
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    const viewer = await browser.newContext({baseURL:origin})
    await login(viewer,process.env.TEST_VIEWER)
    const page = await viewer.newPage()
    const pins = response => {
      const url = new URL(response.url())
      return url.pathname==='/api/v1/articles' && url.searchParams.get('pinnedOnly')==='true'
    }
    const [home] = await Promise.all([page.waitForResponse(pins),page.goto('/')])
    assert.equal(new URL(home.url()).searchParams.get('pageSize'),'3')
    const {items} = await home.json()
    assert.equal(items.length,3)
    const pinnedSection = page.getByRole('region',{name:/bài ghim|bài viết được ghim|sự cố/i})
    const articleLinks = pinnedSection.locator('a[href^="/articles/"]:visible')
    await articleLinks.first().waitFor()
    const urls = await articleLinks.evaluateAll(links=>[...new Set(links.map(link=>link.getAttribute('href')))])
    assert.deepEqual(urls,items.map(card=>card.url))
    const showAll = pinnedSection.getByRole('link',{name:/xem tất cả/i})
    await Promise.all([page.waitForResponse(pins),showAll.click()])
    assert.equal(new URL(page.url()).pathname,'/incidents')
    const all = await (await viewer.request.get('/api/v1/articles?pinnedOnly=true&pageSize=50')).json()
    assert.equal(all.total,5)
    for (const card of all.items) {
      const link = page.locator('a[href="'+card.url+'"]:visible').first()
      if (!await link.count()) {
        const next = page.getByRole('button',{name:/trang sau|tiếp/i})
        await Promise.all([page.waitForResponse(pins),next.click()])
      }
      await link.waitFor()
    }
    await page.locator('a[href="'+all.items.at(-1).url+'"]:visible').first().click()
    await page.getByRole('heading',{name:all.items.at(-1).title,exact:true}).waitFor()
    const admin = await browser.newContext({baseURL:origin})
    await login(admin,process.env.TEST_ADMIN)
    const manage = await admin.newPage()
    for (const path of ['/admin/notices','/admin/articles']) {
      await manage.goto(path)
      await manage.getByRole('button',{name:/bỏ ghim/i}).first().waitFor()
      assert.equal(await manage.getByRole('button',{name:/đã xử lý|sửa nội dung thông báo/i}).count(),0)
    }
  } finally {await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
