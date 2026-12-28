// Browser regression with controlled delays, NOT live Supabase latency measurements.
async function run(page) {
  const origin = 'http://localhost:5173'
  const check = (condition, message) => {if (!condition) throw Error(message)}
  const context = await page.context().browser().newContext({viewport:{width:1440,height:1000}})
  const testPage = await context.newPage()
  const user = {id:'perf-local',loginName:'perf@local.invalid',displayName:'Kiểm thử',role:'Admin',mustChangePassword:false}
  const doc = {type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Nội dung kiểm thử hiệu năng.'}]}]}
  const imageId = 'c0fe0000-0000-4000-8000-000000000001'
  const card = {code:1000,title:'Bài kiểm thử hiệu năng',url:'/articles/1000',articleType:'issue',descriptionSnippet:'Nội dung kiểm thử.',
    publishedAt:new Date().toISOString(),publishedByDisplayName:user.displayName,pinnedAt:new Date().toISOString(),
    coverUrl:'/api/v1/files/'+imageId+'/thumbnail',product:null,module:null,tags:[]}
  const noImage = {...card,code:1001,title:'Bài không ảnh',url:'/articles/1001',coverUrl:null}
  const detail = {...card,coverUrl:null,title:'Nội dung mới đã xuất bản',articleFormat:'freeform',contentDoc:doc,descriptionDoc:doc,resolutionDoc:doc,attachments:[],errorCodes:[]}
  const draft = {id:'draft-1',title:detail.title,articleFormat:'freeform',richTextVersion:2,contentDoc:doc,descriptionDoc:doc,resolutionDoc:doc,
    draftVersion:'v1',metadata:{articleType:'issue',productId:null,moduleId:null,tagIds:[],errorCodes:[],alternativePhrases:[],appliedVersions:null},attachmentRefs:[]}
  const editor = {code:1000,state:'published',articleVersion:'v1',currentPublishedRevisionId:'revision-1',currentPublicSummary:card,draft}
  let published = false
  let backgroundFinished = false
  let backgroundStarted = false
  const requests = []
  const errors = []
  testPage.on('pageerror',error=>errors.push(error.message))
  await testPage.route('https://*.supabase.co/**',async route=>{
    const request=route.request(),url=new URL(request.url())
    const isRpc=url.pathname.endsWith('/rest/v1/rpc/mini_social_api'),payload=isRpc?request.postDataJSON():null
    const api=isRpc?payload.p_path:url.pathname.split('/functions/v1/api/')[1]
    if(isRpc)url.search=new URLSearchParams(payload.p_query).toString()
    requests.push({api,method:isRpc?payload.p_method:request.method()})
    const json = body => route.fulfill({json:isRpc?{status:200,body}:body,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Expose-Headers':'Server-Timing','Server-Timing':'auth;dur=20, rpc;dur=30, edge;dur=55'}})
    if(url.pathname==='/auth/v1/token')return json({access_token:'fixture',refresh_token:'fixture-refresh',expires_in:3600})
    if(api==='auth/me')return json(user)
    if(api==='catalog')return json({products:[],modules:[],tags:[],articleTypes:[{id:'issue',name:'Báo lỗi',active:true}],publishers:[],aliases:[]})
    if(api==='articles'){
      await new Promise(resolve=>setTimeout(resolve,80))
      return json({items:url.searchParams.get('pinnedOnly')?[card]:[card,noImage],total:url.searchParams.get('pinnedOnly')?1:2,page:1,pageSize:20})
    }
    if(api==='articles/1000')return json({...detail,title:published?detail.title:'Bản công khai cũ'})
    if(api==='admin/articles/1000/publish'){
      published=true
      await new Promise(resolve=>setTimeout(resolve,80))
      return json({code:1000,publishedRevisionId:'revision-2',articleVersion:'v2'})
    }
    if(api==='admin/articles/1000'){
      if(published){backgroundStarted=true;await new Promise(resolve=>setTimeout(resolve,3000));backgroundFinished=true}
      return json(editor)
    }
    if(api?.startsWith('files/'))return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB6kAAAAASUVORK5CYII=','base64')})
    return json({items:[],total:0,page:1,pageSize:20})
  })
  try {
    await testPage.goto(origin)
    await testPage.getByLabel('Email',{exact:true}).fill(user.loginName)
    await testPage.getByLabel('Mật khẩu',{exact:true}).fill('Local-fixture-only-123!')
    await testPage.getByRole('button',{name:'Đăng nhập',exact:true}).click()
    await testPage.getByRole('heading',{name:'Cẩm nang xử lý sự cố',exact:true}).waitFor()
    await testPage.waitForFunction(()=>window.vacomPerformance?.samples().some(s=>s.kind==='ui'&&s.route==='catalog-list'))
    await testPage.waitForFunction(()=>document.querySelector('.article-cover img')?.naturalWidth>0)
    check(!requests.some(r=>/^articles\/\d+$/.test(r.api??'')),'List fetched article details to discover covers')
    check(requests.filter(r=>r.api?.startsWith('files/')).length===1,'Duplicate cover file fetch for same image')
    const listMetrics=await testPage.evaluate(()=>window.vacomPerformance.samples())
    check(listMetrics.some(s=>s.kind==='api'&&s.transport==='rpc'&&s.authMs===undefined),'Direct RPC metrics must identify the transport without inventing Edge stages')
    await testPage.evaluate(()=>{location.hash='#/articles/1000'})
    await testPage.locator('article.panel.detail').getByRole('heading',{name:'Bản công khai cũ',exact:true}).waitFor()
    await testPage.evaluate(()=>{location.hash='#/admin/articles/1000'})
    await testPage.getByRole('button',{name:'Xem trước',exact:true}).click()
    await testPage.getByLabel('Tôi đã kiểm tra nội dung.').check()
    const start=Date.now()
    await testPage.getByRole('button',{name:'Xuất bản',exact:true}).click()
    await testPage.waitForURL('**/#/articles/1000')
    await testPage.locator('article.panel.detail').getByRole('heading',{name:detail.title,exact:true}).waitFor()
    check(!backgroundStarted,'Publication unnecessarily refetched the editor being left')
    check(!backgroundFinished,'Publication waited for editor refetch')
    await testPage.waitForFunction(()=>window.vacomPerformance.samples().some(s=>s.kind==='ui'&&s.route==='publish-to-article'))
    const metrics=await testPage.evaluate(()=>window.vacomPerformance.samples())
    check(errors.length===0,errors.join('; '))
    return {result:'PASS',source:'controlled browser fixtures, not live Supabase',redirectMs:Date.now()-start,backgroundDelayMs:3000,listMetrics,publicationMetrics:metrics.filter(s=>s.method==='POST'||s.route==='publish-to-article')}
  } finally {await context.close()}
}
