// End-to-end Profile tests against a disposable local PostgreSQL database.
// Build with VITE_SUPABASE_URL=https://profile-test.supabase.co, fixture key, RPC,
// and outDir ../.worktrees/profile-test/site. Run with PROFILE_TEST_DB from SQL harness.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const http=require('node:http')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const db=process.env.PROFILE_TEST_DB
assert.match(db||'',/^mini_social_check_[a-f0-9]{32}$/,'Only isolated test databases are allowed')
const root=path.resolve(__dirname,'../..')
const site=path.join(root,'.worktrees/profile-test/site')
const artifacts=path.join(root,'.worktrees/profile-test/results')
fs.mkdirSync(artifacts,{recursive:true})
const pg=process.env.PSQL_BIN||'C:/Program Files/PostgreSQL/18/bin/psql.exe'
function sql(input){return execFileSync(pg,['-X','-w','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-h','127.0.0.1','-p','55439','-U','postgres','-d',db],{input,encoding:'utf8',stdio:['pipe','pipe','pipe'],env:{...process.env,PGCLIENTENCODING:'UTF8',PGCONNECT_TIMEOUT:'5'}}).trim()}
const accounts={'admin':'f700','viewer-a':'f800','viewer-b':'f900'}
const userId=token=>accounts[token]+'0000-0000-4000-8000-000000000001'
function rpc(args,token='admin'){
 const prefix=accounts[token]
 if(!prefix)return {error:{code:'PT401',message:'session_invalid'}}
 const payload=Buffer.from(JSON.stringify(args)).toString('base64')
 try{return {data:JSON.parse(sql(`BEGIN; SET LOCAL request.jwt.claims='{"sub":"${userId(token)}","session_id":"${prefix}0000-0000-4000-8000-000000000011"}'; SET LOCAL ROLE authenticated;
 SELECT public.mini_social_api(d->>'p_method',d->>'p_path',coalesce(d->'p_query','{}'),nullif(d->'p_body','null'),d->>'p_key') FROM (SELECT convert_from(decode('${payload}','base64'),'UTF8')::jsonb AS d) args; COMMIT;`))}}
 catch(error){const match=String(error.stderr).match(/ERROR:\s+(PT\d{3}|[A-Z0-9]{5}):\s+([^\r\n]+)/);return {error:{code:match?.[1]||'XX000',message:match?.[2]||'database_error'}}}
}
function call(method,route,query={},body=null,token='admin',key=null){
 const result=rpc({p_method:method,p_path:route,p_query:query,p_body:body,p_key:key},token)
 assert.ok(!result.error,JSON.stringify({method,route,error:result.error}))
 return result.data.body
}
function publish(title,ids=[]){
 let a=call('POST','admin/articles',{}, {articleFormat:'freeform'},'admin',crypto.randomUUID())
 const p='admin/articles/'+a.code
 a=call('PUT',p+'/draft',{}, {draftId:a.draft.id,draftVersion:a.draft.draftVersion,articleVersion:a.articleVersion,title,richTextVersion:2,articleFormat:'freeform',contentDoc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Nội dung công khai: '+title}]}]},metadata:{articleType:'issue',tagIds:[],errorCodes:[],alternativePhrases:[]},attachmentRefs:[]})
 if(ids.length){const links=call('GET',p+'/questions');call('PUT',p+'/questions',{}, {questionIds:ids,version:links.version})}
 call('POST',p+'/publish',{}, {draftId:a.draft.id,draftVersion:a.draft.draftVersion,articleVersion:a.articleVersion,confirmVerified:true},'admin',crypto.randomUUID())
 return a.code
}
async function main(){
 sql("TRUNCATE mini_social.article_questions,mini_social.question_attachments,mini_social.questions,mini_social.operation_receipts,mini_social.article_revisions,mini_social.articles,mini_social.supabase_sessions,mini_social.user_roles,mini_social.users,auth.sessions,auth.users CASCADE;")
 // The SQL regression suites rolled back, so fixture IDs are available in this isolated DB.
 sql(fs.readFileSync(path.join(root,'backend-supabase/supabase/tests/profile.sql'),'utf8').split("SELECT set_config('request.jwt.claims'")[0]+'COMMIT;')
 const questions=call('GET','questions',{scope:'mine',page:2},null,'viewer-a')
 const question=questions.items[0]
 const first=publish('Phản hồi hóa đơn A',[question.id])
 const second=publish('Phản hồi hóa đơn B',[question.id])
 for(let n=0;n<13;n++)call('POST','admin/articles',{}, {articleFormat:'freeform'},'admin',crypto.randomUUID())
 // One published article with a separate working draft.
 let a=call('GET','admin/articles/'+first)
 call('POST','admin/articles/'+first+'/draft/from-current',{}, {articleVersion:a.articleVersion})
 const requests=[],pageErrors=[],steps=[]
 const project='https://profile-test.supabase.co', origin='http://127.0.0.1:5192'
 let failSave='',failLoad=false,expired=false,delaySave=0
 const {createHandler}=await import(pathToFileURL(path.join(root,'backend-supabase/supabase/functions/api/core.ts')).href)
 const upstream=async(url,init)=>{
  const token=new Headers(init.headers).get('Authorization')?.replace('Bearer ','')
  if(url.endsWith('/auth/v1/user'))return Response.json(expired?{message:'expired'}:{id:userId(token)},{status:expired?401:200})
  const result=rpc(JSON.parse(init.body),token)
  return Response.json(result.error??result.data,{status:result.error?400:200})
 }
 const handler=createHandler({url:project,key:'sb_publishable_fixture',origins:[origin]}, {fetch:upstream})
 // Check real SQL through Edge (not merely a forwarding stub).
 for(const token of ['viewer-a','viewer-b','admin']){
  for(const route of ['me/profile','questions?scope=mine&page=2&pageSize=20','admin/articles?scope=mine&page=2&pageSize=12']){
   const response=await handler(new Request(project+'/functions/v1/api/'+route,{headers:{Authorization:'Bearer '+token,Origin:origin}}))
   assert.equal(response.status,route.startsWith('admin/')&&token!=='admin'?403:200)
   const result=await response.json()
   if(route.startsWith('questions')&&token==='viewer-a')assert.equal(result.items.length,5)
  }
 }
 steps.push('Real SQL over Edge: identity, personal scopes, pagination, Viewer/Admin access')
 const server=http.createServer((req,res)=>{
  const file=path.resolve(site,'.'+decodeURIComponent(new URL(req.url,origin).pathname))
  if(!file.startsWith(site+path.sep)&&file!==site){res.writeHead(403);res.end();return}
  const target=fs.existsSync(file)&&fs.statSync(file).isFile()?file:path.join(site,'index.html')
  res.setHeader('Content-Type',target.endsWith('.js')?'text/javascript':target.endsWith('.css')?'text/css':target.endsWith('.png')?'image/png':'text/html; charset=utf-8')
  fs.createReadStream(target).pipe(res)
 })
 await new Promise(resolve=>server.listen(5192,'127.0.0.1',resolve))
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})})
 let page
 async function context(token='viewer-a'){
  const c=await browser.newContext({viewport:{width:1440,height:1000}})
  await c.addInitScript(({project,token})=>{try{localStorage.setItem('vacom.supabase.session.'+project,JSON.stringify({access_token:token,refresh_token:token,expires_in:3600,expiresAt:Date.now()+3600000}))}catch{}},{project,token})
  await c.route('https://*.supabase.co/**',async route=>{
   const request=route.request(),url=new URL(request.url())
   assert.equal(url.origin,project,'No real cloud requests are allowed')
   const token=request.headers().authorization?.replace('Bearer ','')
   const respond=(json,status=200)=>route.fulfill({json,status,headers:{'Access-Control-Allow-Origin':origin}})
   if(url.pathname==='/auth/v1/token'){
    const input=request.postDataJSON()
    const account=input.email?.startsWith('viewerB')?'viewer-b':input.email?.startsWith('types')?'admin':'viewer-a'
    return respond({access_token:account,refresh_token:account,expires_in:3600})
   }
   if(url.pathname==='/auth/v1/logout')return respond({})
   if(url.pathname.includes('/functions/v1/api/')){
    const response=await handler(new Request(url,{method:request.method(),headers:request.headers(),body:request.method()==='GET'?undefined:request.postData()}))
    return respond(await response.json().catch(()=>null),response.status)
   }
   const args=request.postDataJSON()
   requests.push({token,...args})
   if(expired)return respond({code:'PT401',message:'session_invalid'},401)
   if(args.p_path==='me/profile' && args.p_method==='GET' && failLoad)return respond({},503)
   if(args.p_path==='questions' && args.p_query.keyword==='networkerror')return respond({},503)
   if(args.p_path==='me/profile' && args.p_method==='PATCH'){
    if(delaySave)await new Promise(resolve=>setTimeout(resolve,delaySave))
    if(failSave==='before'){failSave='';return route.abort('failed')}
    if(failSave==='after'){failSave='';rpc(args,token);return route.abort('failed')}
   }
   const result=rpc(args,token)
   return respond(result.error??result.data,result.error?400:200)
  })
  c.on('page',p=>p.on('pageerror',error=>pageErrors.push(error.message)))
  return c
 }
 const button=name=>page.getByRole('button',{name,exact:true})
 const text=value=>page.getByText(value,{exact:true})
 const open=async(route)=>{await page.goto(origin+'/#'+route);await page.locator('.mode-shell[data-ready=true]').waitFor()}
 const settled=async()=>page.waitForFunction(()=>!document.querySelector('[aria-busy=true]'))
 const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow')
 const profileLayout=async()=>{
  const layout=await page.evaluate(()=>{
   const main=document.querySelector('.layout > main'),heading=main.querySelector('.admin-heading h1'),form=main.querySelector('form[data-slot=card]')
   const styles=getComputedStyle(main),left=main.getBoundingClientRect().left+parseFloat(styles.paddingLeft)
   return {left,heading:heading.getBoundingClientRect().left,form:form.getBoundingClientRect().left,width:form.getBoundingClientRect().width,available:main.clientWidth-parseFloat(styles.paddingLeft)-parseFloat(styles.paddingRight)}
  })
  assert.ok(Math.abs(layout.heading-layout.left)<2,'Profile heading must align with shared page gutter')
  assert.ok(Math.abs(layout.form-layout.left)<2 && Math.abs(layout.width-layout.available)<2,'Profile card must use shared full-width page layout')
 }
 const step=async(name,fn)=>{console.log('RUN',name);await fn();steps.push(name);console.log('PASS',name)}
 try{
  const c=await context();page=await c.newPage();page.setDefaultTimeout(10000)
  await step('Viewer account menu: keyboard, outside dismissal and role-specific links',async()=>{
   await open('/me');await page.getByLabel('Tên hiển thị',{exact:true}).waitFor()
   await button('Menu tài khoản').focus();await page.keyboard.press('Enter')
   await page.getByRole('link',{name:'Hồ sơ cá nhân',exact:true}).waitFor()
   assert.equal(await page.getByRole('link',{name:'Bài do tôi tạo',exact:true}).count(),0)
   assert.equal(await page.getByRole('link',{name:'Đã lưu',exact:true}).count(),0)
   await page.keyboard.press('Escape');assert.equal(await button('Menu tài khoản').getAttribute('data-state'),'closed')
   assert.equal(await button('Menu tài khoản').evaluate(e=>e===document.activeElement),true)
   await button('Menu tài khoản').click();await page.getByRole('heading',{name:'Hồ sơ cá nhân'}).click()
   assert.equal(await button('Menu tài khoản').getAttribute('data-state'),'closed')
  })
  await step('Profile validation, no-change state, trim and synchronized author name',async()=>{
   const input=page.getByLabel('Tên hiển thị',{exact:true})
   assert.ok(await button('Lưu thay đổi').isDisabled())
   await input.fill('  Viewer A  ');assert.ok(await button('Lưu thay đổi').isDisabled())
   await input.fill('   ');await button('Lưu thay đổi').click();await text('Nhập tên hiển thị từ 1 đến 100 ký tự.').waitFor()
   assert.equal(await input.evaluate(e=>e===document.activeElement),true)
   await input.fill('a'.repeat(101));await button('Lưu thay đổi').click();assert.ok(await input.getAttribute('aria-invalid')==='true')
   await input.fill('  Nguyễn An  ');await button('Lưu thay đổi').click();await text('Đã cập nhật hồ sơ').waitFor()
   assert.equal(call('GET','me/profile',{},null,'viewer-a').displayName,'Nguyễn An')
   assert.ok((await button('Menu tài khoản').innerText()).includes('Nguyễn An'))
   await profileLayout();await page.screenshot({path:path.join(artifacts,'profile-1440.png'),fullPage:true});await fit()
   await button('Menu tài khoản').click();await page.getByRole('link',{name:'Hồ sơ cá nhân',exact:true}).waitFor()
   await page.screenshot({path:path.join(artifacts,'account-menu-1440.png'),fullPage:true});await page.keyboard.press('Escape')
  })
  await step('Profile protects unsaved input on navigation, cancel and password change',async()=>{
   await page.getByLabel('Tên hiển thị',{exact:true}).fill('Tên đang nhập')
   await page.getByRole('link',{name:'Câu hỏi của tôi',exact:true}).click();await page.getByRole('dialog',{name:'Bỏ thay đổi hồ sơ?'}).waitFor()
   await button('Ở lại').click();assert.equal(await page.getByLabel('Tên hiển thị',{exact:true}).inputValue(),'Tên đang nhập')
   await page.getByRole('link',{name:'Câu hỏi của tôi',exact:true}).click()
   await button('Bỏ thay đổi').click()
   await open('/me')
   await page.getByLabel('Tên hiển thị',{exact:true}).waitFor();assert.equal(await page.getByLabel('Tên hiển thị',{exact:true}).inputValue(),'Nguyễn An')
   await page.getByLabel('Tên hiển thị',{exact:true}).fill('Chưa lưu')
   await button('Đổi mật khẩu').click()
   await page.getByRole('dialog',{name:'Đổi mật khẩu'}).waitFor()
   await page.keyboard.press('Escape')
   assert.equal(await page.getByLabel('Tên hiển thị',{exact:true}).inputValue(),'Chưa lưu')
   await page.getByRole('link',{name:'Câu hỏi của tôi',exact:true}).click()
   await button('Bỏ thay đổi').click()
   await open('/me')
   await page.getByLabel('Tên hiển thị',{exact:true}).waitFor()
  })
  await step('Two tabs conflict: keep typed name requires explicit second save',async()=>{
   const tab=await c.newPage();await tab.goto(origin+'/#/me');await tab.getByLabel('Tên hiển thị',{exact:true}).waitFor()
   await page.getByLabel('Tên hiển thị',{exact:true}).fill('Tên tab một')
   await tab.getByLabel('Tên hiển thị',{exact:true}).fill('Tên tab hai');await tab.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();await tab.getByText('Đã cập nhật hồ sơ',{exact:true}).waitFor()
   await button('Lưu thay đổi').click();await text('Hồ sơ đã thay đổi ở nơi khác.').waitFor()
   await button('So sánh').click();await page.getByRole('dialog',{name:'So sánh tên hiển thị'}).waitFor()
   assert.equal(await page.getByLabel('Tên trên hệ thống',{exact:true}).inputValue(),'Tên tab hai');await button('Giữ tên vừa nhập').click()
   assert.equal(call('GET','me/profile',{},null,'viewer-a').displayName,'Tên tab hai')
   assert.equal(await page.getByLabel('Tên hiển thị',{exact:true}).inputValue(),'Tên tab một')
   await button('Lưu thay đổi').click();await text('Đã cập nhật hồ sơ').waitFor()
   await tab.getByLabel('Tên hiển thị',{exact:true}).fill('Tên cũ bị xung đột');await tab.getByRole('button',{name:'Lưu thay đổi',exact:true}).click()
   await tab.getByRole('button',{name:'So sánh',exact:true}).click();await tab.getByRole('button',{name:'Dùng bản hệ thống',exact:true}).click()
   assert.equal(await tab.getByLabel('Tên hiển thị',{exact:true}).inputValue(),'Tên tab một');await tab.close()
  })
  await step('Lost save responses: reconcile committed writes and retry uncommitted writes',async()=>{
   await page.getByLabel('Tên hiển thị',{exact:true}).fill('Lưu mất phản hồi');failSave='after'
   const count=requests.filter(r=>r.p_path==='me/profile'&&r.p_method==='PATCH').length
   await button('Lưu thay đổi').click();await text('Chưa nhận được xác nhận lưu hồ sơ. Hãy thử lại.').waitFor();await button('Thử lại').waitFor();await button('Thử lại').click();await text('Đã cập nhật hồ sơ').waitFor()
   assert.equal(requests.filter(r=>r.p_path==='me/profile'&&r.p_method==='PATCH').length,count+1)
   await page.getByLabel('Tên hiển thị',{exact:true}).fill('Thử lại thành công');failSave='before'
   await button('Lưu thay đổi').click();await button('Thử lại').click();await text('Đã cập nhật hồ sơ').waitFor()
   assert.equal(call('GET','me/profile',{},null,'viewer-a').displayName,'Thử lại thành công')
   delaySave=500;await page.getByLabel('Tên hiển thị',{exact:true}).fill('Đang gửi');await button('Lưu thay đổi').click()
   assert.ok(await button('Đang lưu…').isDisabled());await text('Đã cập nhật hồ sơ').waitFor();delaySave=0
  })
  await step('Personal questions: more than 20, combined filters, page clamp, clear retains scope',async()=>{
   await page.getByRole('link',{name:'Câu hỏi của tôi',exact:true}).click();await text('25 câu hỏi').waitFor()
   assert.equal(await page.getByRole('navigation',{name:'Phạm vi câu hỏi'}).getByRole('link',{name:'Câu hỏi của tôi',exact:true}).getAttribute('aria-current'),'page')
   await page.screenshot({path:path.join(artifacts,'questions-1440.png'),fullPage:true})
   await page.setViewportSize({width:1280,height:900});await fit();await page.screenshot({path:path.join(artifacts,'questions-1280.png'),fullPage:true});await page.setViewportSize({width:1440,height:1000})
   assert.equal(await page.locator('.qa-card').count(),20)
   await page.getByRole('button',{name:'Dạng danh sách',exact:true}).click();await button('Trang sau').click();await page.waitForURL(/page=2/)
   await page.waitForFunction(()=>document.querySelectorAll('.qa-card').length===5)
   await page.getByLabel('Tìm câu hỏi',{exact:true}).fill('hoa don');await page.waitForURL(/keyword=hoa\+don/)
   assert.ok(!new URLSearchParams(new URL(page.url()).hash.split('?')[1]).has('page'))
   await page.getByRole('combobox',{name:'Trạng thái phản hồi'}).click();await page.getByRole('option',{name:'Chưa phản hồi',exact:true}).click()
   await text('24 câu hỏi').waitFor()
   await page.getByLabel('Tìm câu hỏi',{exact:true}).fill('missing');await text('Không tìm thấy câu hỏi phù hợp').waitFor()
   await button('Xóa bộ lọc').click();assert.ok(page.url().includes('scope=mine'));await text('25 câu hỏi').waitFor()
   await page.getByLabel('Tìm câu hỏi',{exact:true}).fill('networkerror');await text('Không tải được dữ liệu').waitFor()
   await page.getByLabel('Tìm câu hỏi',{exact:true}).fill('');await text('25 câu hỏi').waitFor()
   await open('/questions?scope=mine&page=999');await page.waitForURL(/page=2/);await page.waitForFunction(()=>document.querySelectorAll('.qa-card').length===5)
  })
  await step('Question → each published response → question → original page and scroll',async()=>{
   await page.evaluate(()=>window.scrollTo(0,200))
   const position=await page.evaluate(()=>scrollY)
   await page.getByRole('link',{name:new RegExp(question.title)}).click();await page.getByRole('heading',{name:question.title,exact:true}).waitFor()
   for(const title of ['Phản hồi hóa đơn A','Phản hồi hóa đơn B']){
    await page.getByRole('link',{name:title,exact:true}).click();await page.getByRole('link',{name:'Về câu hỏi',exact:true}).waitFor()
    await page.getByRole('heading',{name:title,exact:true}).waitFor();await page.getByRole('link',{name:'Về câu hỏi',exact:true}).click()
   }
   await page.locator('.qa-back').click();await page.waitForURL(/questions\?.*page=2/);await settled()
   await page.waitForFunction(y=>Math.abs(scrollY-y)<3,position)
   assert.equal(await page.getByRole('button',{name:'Dạng danh sách',exact:true}).getAttribute('aria-pressed'),'true')
  })
  await step('New question opens detail; mine backlink resets filters; cancel retains original list',async()=>{
   await open('/questions?scope=mine&keyword=hoa+don&page=2&status=unanswered')
   await page.getByRole('link',{name:'Tạo câu hỏi',exact:true}).first().click()
   await page.getByPlaceholder('Bạn muốn hỏi điều gì?').fill('Câu hỏi mới từ hồ sơ')
   await page.locator('.qa [contenteditable=true]').first().fill('Nội dung câu hỏi mới')
   await button('Hủy').click();await button('Tiếp tục viết').click();await button('Đăng câu hỏi').click()
   await page.getByRole('heading',{name:'Câu hỏi mới từ hồ sơ',exact:true}).waitFor()
   await text('Chưa có bài phản hồi').waitFor();await page.locator('.qa-back').click()
   assert.ok(page.url().endsWith('/questions?scope=mine'));await text('26 câu hỏi').waitFor()
   await open('/questions?scope=mine&keyword=hoa+don&page=2')
   await page.getByRole('link',{name:'Tạo câu hỏi',exact:true}).click();await button('Hủy').click()
   assert.ok(page.url().includes('keyword=hoa+don&page=2'))
  })
  await step('1280px layout, long names, profile loading failure and retry',async()=>{
   await open('/me');await page.getByLabel('Tên hiển thị',{exact:true}).fill('Tên rất dài '.repeat(8));await button('Lưu thay đổi').click();await text('Đã cập nhật hồ sơ').waitFor()
   await page.setViewportSize({width:1280,height:900});await fit();await profileLayout();await page.screenshot({path:path.join(artifacts,'profile-1280-long-name.png'),fullPage:true})
   failLoad=true;await page.reload();await text('Chưa thể tải hồ sơ. Hãy thử lại.').waitFor();failLoad=false;await button('Thử lại').click();await page.getByLabel('Tên hiển thị',{exact:true}).waitFor()
   await page.setViewportSize({width:1440,height:1000})
   await open('/admin/articles?scope=mine');await text('Bạn không có quyền truy cập').waitFor()
  })
  await step('Published response withdrawn refreshes question status and offers a return link',async()=>{
   await open('/questions/'+question.code+'?scope=mine&page=2')
   await page.getByRole('link',{name:'Phản hồi hóa đơn B',exact:true}).waitFor()
   sql(`UPDATE mini_social.articles SET state='archived',archived_at=now() WHERE article_code IN (${first},${second});`)
   await page.getByRole('link',{name:'Phản hồi hóa đơn B',exact:true}).click();await text('Bài viết đã ngừng áp dụng.').waitFor()
   await page.getByRole('link',{name:'Về câu hỏi',exact:true}).click();await text('Chưa phản hồi').waitFor();assert.equal(await page.locator('.qa-related').count(),0)
   sql(`UPDATE mini_social.articles SET state='published',archived_at=NULL WHERE article_code IN (${first},${second});`)
  })
  await step('Admin list: mine, 12/page, same destinations in table/grid, public/draft and history',async()=>{
   const ac=await context('admin');const old=page;page=await ac.newPage();page.setDefaultTimeout(10000)
   await open('/admin/articles?scope=mine');await page.locator('.article-grid li').first().waitFor()
   assert.equal(await page.getByRole('link',{name:'Tạo bài',exact:true}).count(),1)
   assert.equal(await page.locator('.article-grid li').count(),12)
   await button('Menu tài khoản').click();await page.getByRole('link',{name:'Bài do tôi tạo',exact:true}).waitFor();await page.keyboard.press('Escape')
   await button('Trang sau').click();await page.waitForURL(/page=2/);await page.waitForFunction(()=>document.querySelectorAll('.article-grid li').length===3)
   await page.getByRole('link',{name:'Mở nháp bài '+first,exact:true}).click();await page.getByText('Bạn đang sửa bản nháp; người đọc vẫn xem bản đã xuất bản.',{exact:true}).waitFor()
   await page.getByRole('link',{name:'Xem bản đã đăng',exact:true}).click();await page.getByRole('heading',{name:'Phản hồi hóa đơn A',exact:true}).waitFor()
   await page.getByRole('link',{name:'Về quản lý bài',exact:true}).click();assert.ok(page.url().includes('scope=mine&page=2'))
   await button('Dạng bảng').click();await page.locator('tbody tr').first().waitFor();assert.equal(await page.locator('tbody tr').count(),3)
   await button('Thao tác khác bài '+first).click();await page.getByRole('link',{name:'Lịch sử',exact:true}).click()
   await page.getByRole('link',{name:'Về quản lý bài',exact:true}).click();assert.ok(page.url().includes('scope=mine&page=2'))
   await page.screenshot({path:path.join(artifacts,'admin-1440.png'),fullPage:true})
   await fit();await page.setViewportSize({width:1280,height:900});await fit();await page.screenshot({path:path.join(artifacts,'admin-1280.png'),fullPage:true})
   await page.setViewportSize({width:1440,height:1000})
   await step('Pin confirmation: cancel, stale version and filtering after pin/unpin',async()=>{
    await button('Thao tác khác bài '+second).click();await button('Ghim vào Sự cố').click();await text('Thao tác thay đổi mục Sự cố đang diễn ra của toàn công ty.').waitFor()
    await page.getByRole('dialog').getByRole('button',{name:'Hủy',exact:true}).click();assert.equal(call('GET','admin/articles',{pinnedOnly:true}).total,0)
    await button('Ghim vào Sự cố').click()
    sql(`UPDATE mini_social.articles SET row_version=row_version+1 WHERE article_code=${second};`)
    await button('Xác nhận').click();await text('Bài viết đã thay đổi. Danh sách đã được tải lại; hãy kiểm tra trước khi thao tác tiếp.').waitFor()
    await open('/admin/articles?scope=mine&state=published&pinnedOnly=false')
    await button('Thao tác khác bài '+second).click();await button('Ghim vào Sự cố').click();await button('Xác nhận').click()
    await page.waitForFunction(code=>!document.querySelector(`[aria-label="Thao tác khác bài ${code}"]`),second)
    await open('/admin/articles?scope=mine&pinnedOnly=true');await button('Thao tác khác bài '+second).click();await button('Bỏ ghim khỏi Sự cố').click();await button('Xác nhận').click();await text('Không có bài phù hợp').waitFor()
   })
   await step('Archived article without draft: correct primary action and hidden public/pin actions',async()=>{
    sql(`UPDATE mini_social.articles SET state='archived',archived_at=now() WHERE article_code=${second};`)
    await open('/admin/articles?scope=mine&state=archived');await page.getByRole('link',{name:'Mở bài '+second,exact:true}).waitFor()
    await button('Dạng lưới').click();await page.getByRole('link',{name:'Mở bài '+second,exact:true}).click()
    await page.getByRole('link',{name:'Chọn phiên bản để phục hồi',exact:true}).waitFor()
    await page.getByRole('link',{name:'Về quản lý bài',exact:true}).click();assert.ok(page.url().includes('state=archived'))
    await button('Thao tác khác bài '+second).click()
    assert.equal(await page.getByRole('link',{name:'Xem bản đã đăng',exact:true}).count(),0)
    assert.equal(await button('Ghim vào Sự cố').count(),0);await page.keyboard.press('Escape')
    sql(`UPDATE mini_social.articles SET state='published',archived_at=NULL WHERE article_code=${second};`)
   })
   await step('Shared account identity remains consistent in administration grid and list',async()=>{
    await open('/me')
   await button('Đổi mật khẩu').click()
   const passwordDialog=page.getByRole('dialog',{name:'Đổi mật khẩu'})
   const currentPassword=passwordDialog.getByLabel('Mật khẩu hiện tại',{exact:true})
   await passwordDialog.getByRole('button',{name:'Hiện mật khẩu hiện tại',exact:true}).click()
   assert.equal(await currentPassword.getAttribute('type'),'text')
   await passwordDialog.getByRole('button',{name:'Đóng',exact:true}).click()
   assert.equal(await passwordDialog.count(),0)
   await open('/admin/users');await page.locator('.admin-grid .account-identity').first().waitFor()
    assert.equal(await page.locator('.admin-grid .account-identity').count(),3)
    await button('Dạng danh sách').click();await page.locator('.account-list .account-identity').first().waitFor()
    assert.equal(await page.locator('.account-list .account-identity').count(),3);await fit()
   })
   await ac.close();page=old
  })
  await step('Account switch clears personal cached data; forced password and expired session gate profile',async()=>{
   await open('/questions?scope=mine');await text('26 câu hỏi').waitFor()
   await button('Menu tài khoản').click();await button('Đăng xuất').click();await page.getByRole('heading',{name:'Đăng nhập',exact:true}).waitFor()
   await page.getByLabel('Email',{exact:true}).fill('viewerB@test.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fixture')
   await button('Đăng nhập').click();await button('Menu tài khoản').waitFor();await button('Menu tài khoản').click();await page.getByRole('link',{name:'Câu hỏi của tôi',exact:true}).click();await text('3 câu hỏi').waitFor()
   assert.equal(await page.getByText('Câu hỏi mới từ hồ sơ',{exact:true}).count(),0)
   sql(`UPDATE mini_social.users SET must_change_password=true WHERE id='${userId('viewer-b')}';`)
   await open('/me');await page.getByRole('heading',{name:'Đổi mật khẩu lần đầu',exact:true}).waitFor();assert.equal(await button('Menu tài khoản').count(),0)
   sql(`UPDATE mini_social.users SET must_change_password=false WHERE id='${userId('viewer-b')}';`)
   expired=true;await page.reload();await page.getByRole('heading',{name:'Đăng nhập',exact:true}).waitFor();expired=false
  })
  assert.deepEqual(pageErrors,[],'No browser runtime errors')
  fs.writeFileSync(path.join(artifacts,'results.json'),JSON.stringify({database:db,steps,requests:requests.length,browserErrors:pageErrors},null,2))
  console.log('PASS:',steps.length,'groups;',requests.length,'real RPC requests; 0 browser errors')
 }catch(error){
  console.error('FAIL',error);if(page)await page.screenshot({path:path.join(artifacts,'failure.png'),fullPage:true}).catch(()=>{})
  fs.writeFileSync(path.join(artifacts,'failure.json'),JSON.stringify({steps,pageErrors,error:String(error)},null,2));throw error
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
}
main().catch(error=>{console.error(error);process.exit(1)})
