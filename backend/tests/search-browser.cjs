const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')

async function run() {
  const origin = process.env.TEST_UI
  assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
  assert(process.env.TEST_VIEWER?.endsWith('@seed.example.invalid'))
  const browser=await chromium.launch({channel:'chrome'})
  try {
    const ctx=await browser.newContext({baseURL:origin})
    const csrf=await (await ctx.request.get('/api/v1/auth/csrf')).json()
    assert.equal((await ctx.request.post('/api/v1/auth/login',{headers:{[csrf.headerName]:csrf.token},
      data:{loginName:process.env.TEST_VIEWER,password:process.env.TEST_PASSWORD}})).status(),200)
    const page=await ctx.newPage()
    const matches=(path,status)=>r=>new URL(r.url()).pathname==='/api/v1/'+path && r.status()===status
    const [catalog]=await Promise.all([page.waitForResponse(matches('catalog',200)),page.goto('/search')])
    const product=(await catalog.json()).products[0]
    const [filtered]=await Promise.all([page.waitForResponse(matches('search',200)),
      page.goto('/search?'+new URLSearchParams({productId:product.id}))])
    assert.equal(new URL(filtered.url()).searchParams.get('productId'),product.id)
    const card=(await filtered.json()).results[0]
    await page.locator('a[href="'+card.url+'"]').first().click()
    await page.getByRole('heading',{name:card.title,exact:true}).waitFor()
    await page.goBack()
    assert.equal(new URL(page.url()).searchParams.get('productId'),product.id)
    const link='/search?'+new URLSearchParams({q:'#123',productId:product.id})
    await page.route('**/api/v1/search?*',route=>route.fulfill({status:503,json:{code:'service_unavailable'}}),{times:1})
    await page.goto(link)
    const retry=page.getByRole('button',{name:/thử lại/i})
    await retry.waitFor()
    const [recovered]=await Promise.all([page.waitForResponse(matches('search',200)),retry.click()])
    assert.equal((await recovered.json()).directArticle.code,123)
    await page.locator('a[href="/articles/123"]').first().waitFor()
    assert.equal(new URL(page.url()).pathname,'/search')
  } finally { await browser.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})
