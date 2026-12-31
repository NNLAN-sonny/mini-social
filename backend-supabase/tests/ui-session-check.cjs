// Run via Playwright browser_run_code_unsafe filename. All Supabase traffic is mocked.
async function run(page,origin='http://localhost:5173') {
  const context=await page.context().browser().newContext({viewport:{width:1440,height:1000}})
  const tab=await context.newPage()
  const check=(value,message)=>{if(!value)throw Error(message)}
  const admin={id:'session-admin',loginName:'session@local.invalid',displayName:'Admin thử nghiệm',role:'Admin',mustChangePassword:false}
  let currentUser={...admin},meCalls=0,listCalls=0,mode='ok',delay=0
  const errors=[]
  tab.on('pageerror',error=>errors.push(error.message))
  await tab.route('https://*.supabase.co/**',async route=>{
    const request=route.request(),url=new URL(request.url())
    const isRpc=url.pathname.endsWith('/rest/v1/rpc/mini_social_api')
    const payload=isRpc?request.postDataJSON():null
    const api=isRpc?payload.p_path:url.pathname.split('/functions/v1/api/')[1]
    const json=(body,status=200)=>route.fulfill({status:isRpc?200:status,json:isRpc?{status,body}:body,headers:{'Access-Control-Allow-Origin':origin}})
    if(url.pathname==='/auth/v1/token')return json({access_token:'session-fixture',refresh_token:'session-fixture-refresh',expires_in:3600})
    if(url.pathname.startsWith('/auth/v1/logout'))return route.fulfill({status:204})
    if(api==='auth/logout')return isRpc?json(null,204):route.fulfill({status:204})
    if(api==='auth/me'){
      meCalls++
      const snapshot={...currentUser},behavior=mode,wait=delay
      if(behavior==='hang')return
      if(wait)await new Promise(resolve=>setTimeout(resolve,wait))
      if(behavior==='offline')return route.abort('failed')
      try {return await json(behavior==='invalid'?{code:'session_invalid'}:snapshot,behavior==='invalid'?401:200)}
      catch(error){if(!request.failure())throw error}
      return
    }
    if(api==='articles'){listCalls++;return json({items:[],total:0,page:1,pageSize:20})}
    if(api==='catalog')return json({products:[],modules:[],tags:[],articleTypes:[],publishers:[]})
    return json({items:[],total:0,page:1,pageSize:20})
  })
  const state=()=>tab.evaluate(async()=>{const {useIdentity}=window.__sessionIdentity;const s=useIdentity.getState();return {status:s.remoteStatus,id:s.remoteUser?.id,role:s.remoteUser?.role}})
  const sync=(loading=false,force=true)=>tab.evaluate(async({loading,force})=>{const {syncSession}=window.__sessionIdentity;await syncSession(loading,force)},{loading,force})
  const login=async()=>{
    await tab.getByLabel('Email',{exact:true}).fill(admin.loginName)
    await tab.getByLabel('Mật khẩu',{exact:true}).fill('Fixture-only-password-123!')
    await tab.getByRole('button',{name:'Đăng nhập',exact:true}).click()
    await tab.getByRole('heading',{name:'Cẩm nang xử lý sự cố',exact:true}).waitFor()
    await tab.getByText('Chưa có bài đã xuất bản',{exact:true}).waitFor()
    await tab.evaluate(async()=>{
      const resource=performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname==='/src/features/identity/identity.ts')
      if(!resource)throw Error('Cannot find the loaded identity module')
      window.__sessionIdentity=await import(resource.name)
      if(window.__sessionIdentity.useIdentity.getState().remoteStatus!=='ready')throw Error('Loaded the wrong identity module')
    })
  }
  try {
    await tab.goto(origin)
    await login()
    check(meCalls===1,'Login repeated auth/me on arrival at home')
    await tab.getByRole('link',{name:'Sự cố đang diễn ra',exact:true}).click()
    await tab.getByRole('heading',{name:'Sự cố đang diễn ra',exact:true}).waitFor()
    await tab.evaluate(async()=>{document.dispatchEvent(new Event('visibilitychange'));const {syncSession}=window.__sessionIdentity;await syncSession(false,false)})
    check(meCalls===1,'Fresh URL/focus check was not skipped')
    delay=150
    await tab.evaluate(async()=>{const {syncSession}=window.__sessionIdentity;await Promise.all([syncSession(),syncSession(true),syncSession(false,false)])})
    check(meCalls===2,'Concurrent checks were not coalesced')
    delay=0
    await tab.evaluate(()=>{location.hash='#/'})
    await tab.getByText('Chưa có bài đã xuất bản',{exact:true}).waitFor()
    const cachedListCalls=listCalls
    mode='offline'
    await sync(true)
    check((await state()).status==='offline','Network failure was treated as signed-out')
    await tab.getByRole('button',{name:'Thử lại',exact:true}).waitFor()
    mode='ok'
    await tab.getByRole('button',{name:'Thử lại',exact:true}).click()
    await tab.getByText('Chưa có bài đã xuất bản',{exact:true}).waitFor()
    check(listCalls===cachedListCalls,'Transient offline/retry cleared fresh article cache')
    mode='hang'
    const timeoutStart=Date.now()
    await sync(true)
    const timeoutMs=Date.now()-timeoutStart
    check((await state()).status==='offline','Timed-out session check did not leave loading state')
    check(timeoutMs>=9000&&timeoutMs<14000,'Session timeout did not bound complete check')
    mode='ok'
    await sync(true)
    check((await state()).status==='ready','Retry after timeout did not recover')
    // Server-side permission changes are applied by forced checks even inside TTL.
    currentUser={...admin,role:'Viewer'}
    await sync()
    check((await state()).role==='Viewer','Server role change was ignored')
    currentUser={...admin,mustChangePassword:true}
    await sync()
    check((await state()).status==='change-password','Required password change was ignored')
    currentUser={...admin}
    await sync()
    // A delayed old check cannot repopulate the user after logout.
    delay=1000
    await tab.evaluate(async()=>{const {syncSession}=window.__sessionIdentity;window.__oldSessionCheck=syncSession()})
    await tab.getByRole('button',{name:'Menu tài khoản',exact:true}).click()
    await tab.getByRole('button',{name:'Đăng xuất',exact:true}).click()
    await tab.getByRole('heading',{name:'Đăng nhập',exact:true}).waitFor()
    await tab.evaluate(async()=>{await window.__oldSessionCheck})
    check((await state()).status==='signed-out','Late check restored logged-out session')
    delay=0
    await login()
    mode='invalid'
    await sync()
    await tab.getByRole('heading',{name:'Đăng nhập',exact:true}).waitFor()
    check((await state()).id===undefined,'401 retained private identity')
    // Startup restores a real stored token through one fresh verification.
    mode='ok'
    await login()
    const beforeReload=meCalls
    await tab.reload()
    await tab.getByRole('heading',{name:'Cẩm nang xử lý sự cố',exact:true}).waitFor()
    check(meCalls===beforeReload+1,'Reload did not perform exactly one verification')
    check(errors.length===0,errors.join('; '))
    return {result:'PASS',mocked:true,loginAuthMeCalls:1,concurrentChecksRequests:1,timeoutMs,checks:['login/URL/focus reuse','forced checks','coalescing','offline/cache/retry','timeout/retry','role and password restriction','late logout response','401','reload verification']}
  } finally {await context.close()}
}

if(typeof module!=='undefined')module.exports=run
