const assert = require('node:assert/strict')
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const baseURL = process.env.TEST_UI
assert(['localhost','127.0.0.1'].includes(new URL(baseURL).hostname))
assert([process.env.TEST_ADMIN,process.env.TEST_VIEWER].every(name=>name?.endsWith('@seed.example.invalid')))
async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    const ctx=await browser.newContext({baseURL})
    async function write(path,data){
      const csrf=await (await ctx.request.get('/api/v1/auth/csrf')).json()
      const res=await ctx.request.post('/api/v1/'+path,{headers:{[csrf.headerName]:csrf.token,'Idempotency-Key':require('crypto').randomUUID()},data})
      if(!res.ok()) throw new Error(path+' '+res.status())
      return res
    }
    await write('auth/login',{loginName:process.env.TEST_ADMIN,password:process.env.TEST_PASSWORD})
    const article=await (await write('admin/articles',{title:'Kiểm tra trình duyệt'})).json()
    const page=await ctx.newPage()
    await page.goto('/admin/articles/'+article.code)
    const fields=page.locator('input[type=file]')
    await page.route("**/api/v1/admin/articles/*/attachments",r=>r.abort(),{times:1})
    for(let i=0;i<2;i++){
      const name='kiem-tra-'+i+'.txt'
      await fields.nth(i).setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(name)})
      if(i===0)await page.getByRole("button",{name:"Thử lại",exact:true}).click()
      await page.getByRole('link',{name,exact:true}).waitFor()
    }
    await page.locator("[contenteditable=true]").nth(0).fill("Mô tả thử")
    await page.locator("[contenteditable=true]").nth(1).fill("Phương án thử")
    await Promise.all([page.waitForResponse(r=>r.request().method()==="PUT" && r.url().endsWith("/draft") && r.ok()),page.getByRole("button",{name:"Lưu nháp",exact:true}).click()])
    await page.reload()
    for(let i=0;i<2;i++) await page.getByRole('link',{name:'kiem-tra-'+i+'.txt',exact:true}).waitFor()
    const ready=await (await ctx.request.get("/api/v1/admin/articles/"+article.code)).json()
    await write("admin/articles/"+article.code+"/publish",{articleVersion:ready.articleVersion,draftId:ready.draft.id,draftVersion:ready.draft.draftVersion,confirmVerified:true})
    await write("auth/logout")
    await write("auth/login",{loginName:process.env.TEST_VIEWER,password:process.env.TEST_PASSWORD})
    await page.goto("/articles/"+article.code)
    await page.getByRole("link",{name:"kiem-tra-0.txt"}).waitFor()
    const href=await page.getByRole("link",{name:"kiem-tra-1.txt"}).getAttribute("href")
    const downloaded=await ctx.request.get(href)
    if(!downloaded.ok() || await downloaded.text()!=="kiem-tra-1.txt")throw new Error("Viewer download mismatch")
    console.log("Chrome passed network retry and Viewer download")
    console.log('Chrome passed upload, polling, save and reload in both editor sections')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
