// Run with a fresh Playwright page against Vite using VITE_DATA_TRANSPORT=edge and hash routing.
// All requests outside the local frontend are intercepted.
module.exports = async function testAutosave(p, origin='http://127.0.0.1:5187') {
  p.setDefaultTimeout(8000)
  const blank={type:'doc',content:[{type:'paragraph'}]}
  let a,hold,fail=false,n=0,posts=[],released
  const user={id:'tester',loginName:'test@fixture.invalid',displayName:'Test',role:'Admin',mustChangePassword:false}
  p.on('pageerror',e=>console.log(e.message))
  await p.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url())
  if(url.origin===origin)return r.continue()
  const path=url.pathname.split('/functions/v1/api/')[1]
  const json=(json,status=200)=>r.fulfill({status,json,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'}})
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,idempotency-key','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'}})
  if(url.pathname==='/auth/v1/token')return json({access_token:'fixture',refresh_token:'fixture',expires_in:3600})
  if(path==='auth/me')return json(user)
  if(path==='article-types')return json({items:[{id:'howto',name:'Hướng dẫn',isActive:true}]})
  if(path==='catalog')return json({products:[],modules:[],tags:[],publishers:[]})
  const card={code:1000,title:'Test article',url:'/articles/1000',descriptionSnippet:'Test',publishedByDisplayName:'Test'}
  if(path==='articles')return json({items:[card],total:50,page:Number(url.searchParams.get('page')),pageSize:Number(url.searchParams.get('pageSize'))})
  if(path==='search')return json({results:[card],totalCandidates:1,nextCursor:null})
  if(path==='admin/articles'&&req.method()==='GET')return json({items:[{...card,state:'published',hasDraft:!!a?.draft}],pageSize:10,total:30})
  if(path==='admin/articles/1000/revisions')return json({items:[{revisionNumber:1,revisionId:'rev1',publishedAt:new Date().toISOString()}],total:30,pageSize:10})
  if(path==='admin/articles'&&req.method()==='POST'){
  a={code:1000,articleId:req.postDataJSON().clientDraftId,state:'draft',articleVersion:'0',draft:{id:'abc',richTextVersion:2,articleFormat:'freeform',contentDoc:blank,metadata:{tagIds:[],errorCodes:[],alternativePhrases:[]},attachmentRefs:[],title:'',draftVersion:'0'}}
  return json(a,201)}
  if(path==='admin/articles/1000')return json(a)
  if(path==='admin/articles/1000/draft/from-current'){a.draft=structuredClone(posts.at(-1));return json(a)}
  if(path==='admin/articles/1000/draft'){
  const b=req.postDataJSON()
  if(hold)await new Promise(res=>released=res)
  if(fail)return json({title:'save error'},503)
  if(b.draftVersion!==a.draft.draftVersion)return json({title:'concurrency_conflict'},409)
  a.articleVersion=String(++n);a.draft={...a.draft,...b,draftVersion:String(n)}
  return json(a)}
  if(path==='admin/articles/1000/publish'){
  if(req.postDataJSON().draftVersion!==a.draft.draftVersion) return json({},409)
  posts.push(a.draft);a.draft=null;a.state='published';return json({})}
  if(path==='articles/1000')return json({...posts.at(-1),descriptionDoc:blank,resolutionDoc:blank,code:1000,attachments:[],tags:[],publishedAt:new Date().toISOString(),publishedByDisplayName:'Test'})
  return json({items:[],total:0,page:1,pageSize:20})
  })
  const btn=name=>p.getByRole('button',{name,exact:true})
  const title=p.getByLabel('Tiêu đề',{exact:true})
  await p.goto(origin)
  await p.getByLabel('Email',{exact:true}).fill(user.loginName)
  await p.getByLabel('Mật khẩu',{exact:true}).fill('Fixture-only-password-123!')
  await btn('Đăng nhập').click()
  await p.locator('a[href*="articles/new"]').first().click()
  await title.fill('First')
  await btn('Xem trước').click()
  await p.locator('button.back-link').click()
  if(await title.inputValue()!=='First')throw Error('Preview lost new article')
  await p.getByLabel('Loại bài viết',{exact:true}).first().click()
  await p.getByRole('option',{name:'Hướng dẫn'}).click()
  await p.locator('.ProseMirror').first().fill('Test content '.repeat(400))
  await p.evaluate(()=>window.scrollTo(0,550))
  await p.waitForURL('**/#/admin/articles/1000')
  await p.waitForTimeout(100)
  if(await p.evaluate(()=>scrollY)<400)throw Error('First autosave reset scrolling')
  await p.reload()
  await title.waitFor()
  if(await title.inputValue()!=='First')throw Error('lost on reload')
  await title.fill('Publish directly')
  await btn('Xuất bản').click()
  await p.waitForURL('**/#/articles/1000')
  if(posts.length!==1||posts[0].title!=='Publish directly')throw Error('create failed')
  await p.locator('.back-link').click()
  await p.waitForURL('**/#/admin/articles')
  await btn('Trang 2').click()
  await btn('Dạng bảng').click()
  await p.locator('.article-admin-table').waitFor()
  await btn('Dạng lưới').click()
  await p.waitForURL('**/#/admin/articles?page=2')
  await btn('Thao tác khác bài 1000').click()
  await p.getByText('Lịch sử',{exact:true}).click()
  await p.locator('a.back-link').filter({hasText:'Về quản lý bài'}).click()
  await p.waitForURL('**/#/admin/articles?page=2')
  if(a.draft)throw Error('Viewing history created a draft')
  await p.getByRole('link',{name:'Chỉnh sửa bài 1000'}).click()
  await p.getByText('Lịch sử phiên bản',{exact:true}).click()
  await p.getByText('Về màn soạn',{exact:true}).click()
  await p.locator('a.back-link').filter({hasText:'Về quản lý bài'}).click()
  await p.waitForURL('**/#/admin/articles?page=2')
  await p.getByRole('link',{name:'Mở nháp bài 1000'}).click()
  await title.waitFor()
  await btn('Xem trước').click()
  await p.goBack()
  await btn('Xem trước').waitFor()
  if(await title.inputValue()!=='Publish directly')throw Error('Back left the editor')
  await btn('Xem trước').click()
  await btn('Quay lại soạn').click()
  fail=true
  await title.fill('Failed')
  await btn('Thử lưu lại').waitFor()
  if(await title.inputValue()!=='Failed')throw Error('lost edit')
  fail=false;hold=true
  await btn('Thử lưu lại').click()
  for(let i=0;i<50&&!released;i++)await p.waitForTimeout(100)
  if(!released)throw Error('retry never started')
  await title.fill('Latest')
  await btn('Cập nhật bài viết').click()
  hold=false;released()
  await p.waitForURL('**/#/articles/1000')
  if(posts.length!==2||posts[1].title!=='Latest')throw Error('lost update')
  await p.locator('.back-link').click()
  await p.waitForURL('**/#/admin/articles?page=2')
  for(const route of ['/search','/search?q=test','/search?page=2','/incidents?page=2','/?page=2']){
    await p.goto(origin+'/#'+route)
    await p.locator('.news-card-link').first().click()
    await p.waitForURL('**/#/articles/1000')
    await p.locator('.back-link').click()
    await p.waitForURL(origin+'/#'+route)
    if(route.includes('page=2'))await p.locator('.article-pagination [aria-current="page"]').filter({hasText:'2'}).waitFor()
  }
  return {saves:n,published:posts.map(i=>i.title)}
}
