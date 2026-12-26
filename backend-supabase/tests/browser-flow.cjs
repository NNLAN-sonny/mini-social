// UI contract smoke test with intercepted Supabase responses; never writes cloud data.
module.exports = async function run(page) {
  const assert = require('node:assert/strict')
  const origin = process.env.TEST_UI || 'http://localhost:5173'
  assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
  const user={id:'e0000000-0000-4000-8000-000000000001',loginName:'admin@browser.invalid',displayName:'Admin kiểm thử',role:'Admin',mustChangePassword:false}
  const empty={type:'doc',content:[{type:'paragraph'}]}
  let editor={code:1000,state:'draft',articleVersion:'AAAAAAAAAAE=',currentPublicSummary:null,draft:{id:'e0000000-0000-4000-8000-000000000021',draftVersion:'AAAAAAAAAAE=',title:'',descriptionDoc:empty,resolutionDoc:empty,richTextVersion:1,metadata:{productId:null,moduleId:null,tagIds:[],appliedVersions:null,errorCodes:[],alternativePhrases:[]},attachmentRefs:[]}}
  const requests=[];let uploadCount=0
  await page.unrouteAll({behavior:'wait'})
  await page.route('https://*.supabase.co/**',async route=>{
    const request=route.request(), url=new URL(request.url()), path=url.pathname.split('/functions/v1/api/')[1]
    const json=(value,status=200)=>route.fulfill({status,json:value,headers:{'Access-Control-Allow-Origin':origin}})
    requests.push({path:url.pathname,method:request.method()})
    if(url.pathname==='/auth/v1/token')return json({access_token:'test-access',refresh_token:'test-refresh',expires_in:3600})
    if(path==='auth/me')return json(user)
    if(path==='catalog')return json({products:[],modules:[],tags:[],publishers:[]})
    if(path?.startsWith('admin/catalog/')||path==='admin/search-aliases')return json({items:[],total:0})
    if(path==='admin/articles' && request.method()==='POST')return json(editor,201)
    if(path==='admin/articles/1000/draft' && request.method()==='PUT'){
      const data=request.postDataJSON();editor={...editor,articleVersion:'AAAAAAAAAAI=',draft:{...editor.draft,...data,draftVersion:'AAAAAAAAAAI='}};return json(editor)
    }
    if(path==='admin/articles/1000/attachments'){
      uploadCount++;const image=request.postDataBuffer().includes(Buffer.from('demo.png'))
      return json({id:'e0000000-0000-4000-8000-'+String(uploadCount).padStart(12,'0'),status:'ready',mime:image?'image/png':'text/plain',safeReasonCode:'demo_validation_only'},202)
    }
    if(path==='admin/articles/1000/publish')return json({code:1000,publishedRevisionId:'revision',articleVersion:'AAAAAAAAAAM=',publishedAt:new Date().toISOString()})
    if(path==='articles/1000')return json({code:1000,title:editor.draft.title,revisionId:'revision',publishedAt:new Date().toISOString(),publishedByDisplayName:user.displayName,product:null,module:null,tags:[],errorCodes:[],descriptionDoc:editor.draft.descriptionDoc,resolutionDoc:editor.draft.resolutionDoc,attachments:editor.draft.attachmentRefs.map(ref=>({id:ref.attachmentId,name:ref.name,mime:ref.mime,section:ref.section,caption:ref.caption,contentUrl:'/api/v1/files/'+ref.attachmentId+'/content'}))})
    if(path==='admin/articles/1000')return json(editor)
    if(path?.startsWith('files/'))return route.fulfill({body:Buffer.from(path.includes('000000000002')?'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=':'Demo download',path.includes('000000000002')?'base64':'utf8'),contentType:path.includes('000000000002')?'image/png':'text/plain',headers:{'Access-Control-Allow-Origin':origin}})
    return json({items:[],total:0,page:1,pageSize:20})
  })
  await page.goto(origin)
  await page.getByLabel('Email',{exact:true}).fill(user.loginName)
  await page.getByLabel('Mật khẩu',{exact:true}).fill('Browser-Test-123!')
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click()
  await page.getByRole('link',{name:'Quản lý bài viết',exact:true}).click()
  await page.getByRole('link',{name:'Tạo bài',exact:true}).click()
  await page.getByRole('link',{name:'Hai phần riêng',exact:true}).click()
  await page.getByLabel('Tiêu đề',{exact:true}).fill('Kiểm thử bài có tệp')
  await page.getByRole('textbox',{name:'Mô tả lỗi',exact:true}).fill('Nội dung mô tả lỗi')
  await page.getByRole('textbox',{name:'Phương án xử lý',exact:true}).fill('Nội dung hướng dẫn xử lý')
  await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
  await page.getByRole('heading',{name:'Soạn bài 1000',exact:true}).waitFor()
  // The create route is replaced by the persisted-editor route after the first save.
  await page.waitForTimeout(250)
  await page.locator('input[type=file]').first().setInputFiles({name:'huong-dan.txt',mimeType:'text/plain',buffer:Buffer.from('Hướng dẫn thử nghiệm')})
  await page.getByRole('link',{name:'huong-dan.txt',exact:true}).waitFor()
  await page.locator('input[type=file]').first().setInputFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=','base64')})
  await page.getByRole('img',{name:'demo.png',exact:true}).waitFor()
  await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
  await page.getByText('Có thay đổi chưa lưu',{exact:true}).waitFor({state:'hidden'})
  await page.getByRole('button',{name:'Xem trước',exact:true}).click()
  await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).check()
  await page.getByRole('button',{name:'Xuất bản',exact:true}).click()
  await page.getByRole('heading',{name:'Kiểm thử bài có tệp',exact:true}).waitFor()
  await page.getByRole('img',{name:'demo.png',exact:true}).waitFor()
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'huong-dan.txt',exact:true}).click()])
  assert.equal(download.suggestedFilename(),'huong-dan.txt')
  assert.equal(uploadCount,2)
  assert.ok(requests.some(r=>r.path.endsWith('/publish')))
  return {passed:true,scope:'Mocked UI: login, create, save, upload text/image, publish, view image, download file',uploads:uploadCount,url:page.url()}
}
