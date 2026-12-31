// Run against an isolated Vite fixture server configured with questions-test.supabase.co.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
async function main(){
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})})
 const origin=process.env.TEST_UI||'http://127.0.0.1:5193'
 assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}})
  const page=await context.newPage()
  await require('./questions-ui.cjs')(page,origin)
  console.log('PASS: existing question UI regression (uploads, retry, filters, detail and navigation)')
  await context.close()
  const context2=await browser.newContext()
  const page2=await context2.newPage()
  console.log(JSON.stringify(await require('./ui-session-check.cjs')(page2,origin)))
  await context2.close()
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
