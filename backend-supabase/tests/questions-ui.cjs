// Run with a local hash-router build targeting https://questions-test.supabase.co.
// Supabase is intercepted. No credentials or cloud data are used.
module.exports = async function run(page, origin='http://127.0.0.1:5192') {
  const assert=require('node:assert/strict')
  assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
  const project=process.env.TEST_SUPABASE_URL||'https://questions-test.supabase.co'
  const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')
  const user={id:'viewer-a',role:'Viewer',displayName:'Nguyễn An',mustChangePassword:false}
  const files=[]
  const attempts=[]
  const errors=[]
  let saved
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(base=>localStorage.setItem('vacom.supabase.session.'+base,JSON.stringify({
    access_token:'demo',refresh_token:'demo',expires_in:3600,expiresAt:Date.now()+3600000
  })),project)
  await page.route('https://*.supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url())
    assert.equal(url.origin,project)
    const respond=(json,status=200)=>route.fulfill({json,status,headers:{'Access-Control-Allow-Origin':origin}})
    if(url.pathname.endsWith('/questions/uploads')){
      const id=crypto.randomUUID()
      const isImage=req.postDataBuffer().includes(Buffer.from('test.png'))
      const file={id,name:isImage?'test.png':'notes.txt',mime:isImage?'image/png':'text/plain',contentUrl:'/api/v1/files/'+id+'/content'}
      files.push(file)
      return respond({...file,status:'ready'},202)
    }
    if(url.pathname.includes('/files/'))return route.fulfill({body:image,contentType:'image/png',headers:{'Access-Control-Allow-Origin':origin}})
    const {p_path:path,p_method:method,p_query:params,p_body:body}=req.postDataJSON()
    const ok=body=>respond({status:200,body})
    if(path==='auth/me')return ok(user)
    if(path==='catalog')return ok({products:[],modules:[],tags:[],publishers:[]})
    if(path==='questions' && method==='POST'){
      attempts.push(body)
      saved={...body,id:'q1',code:42,tag:'[Hỏi đáp]',authorDisplayName:user.displayName,createdAt:new Date().toISOString(),
        summary:'Không xem được hóa đơn',status:'unanswered',attachmentCount:files.length,attachments:files,articles:[]}
      if(attempts.length===1)return respond({},503)
      return respond({status:201,body:saved})
    }
    if(path==='questions/42')return ok(saved)
    if(path==='questions'){
      if(params.keyword==='broken')return respond({},503)
      const visible=saved && params.status!=='answered' && params.keyword!=='missing'
      return ok({items:visible?[saved]:[],total:visible?21:0,page:Number(params.page),pageSize:20})
    }
    return ok({items:[],total:0})
  })
  const text=value=>page.getByText(value,{exact:true})
  const button=name=>page.getByRole('button',{name,exact:true})
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow')
  await page.goto(origin+'/#/questions')
  await text('Chưa có câu hỏi nào').waitFor()
  await page.getByRole('link',{name:'Tạo câu hỏi'}).click()
  await button('Đăng câu hỏi').click()
  await text('Hãy nhập tiêu đề câu hỏi.').waitFor()
  await page.getByPlaceholder('Bạn muốn hỏi điều gì?').fill('Lỗi hóa đơn')
  await button('Đăng câu hỏi').click()
  await text('Hãy nhập nội dung câu hỏi.').waitFor()
  await page.locator('.qa [contenteditable=true]').first().fill('Không xem được hóa đơn')
  await button('Hủy').click()
  await button('Tiếp tục viết').click()
  await page.getByLabel('Chọn ảnh chèn vào nội dung').setInputFiles({name:'test.png',mimeType:'image/png',buffer:image})
  await page.locator('.qa img').first().waitFor()
  await page.getByLabel('Chọn tệp đính kèm').setInputFiles({name:'empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)})
  await text('Tệp rỗng, hãy chọn tệp khác.').waitFor()
  assert.ok(await button('Đăng câu hỏi').isDisabled())
  await button('Bỏ tệp').click()
  await page.getByLabel('Chọn tệp đính kèm').setInputFiles({name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('notes')})
  await text('notes.txt').waitFor()
  await page.setViewportSize({width:390,height:844})
  await fits()
  await button('Đăng câu hỏi').click()
  await page.locator('.qa [role=alert]').waitFor()
  await button('Đăng câu hỏi').click()
  await page.waitForURL(/\/questions\/42\?scope=mine$/)
  assert.deepEqual(attempts[0],attempts[1])
  assert.equal(attempts[1].attachmentIds.length,2)
  assert.ok(attempts[1].contentDoc.content.some(n=>n.type==='labImage'))
  await text('Chưa phản hồi').waitFor()
  await page.locator('.qa img').first().waitFor()
  await fits()
  user.id='viewer-b'
  user.displayName='Viewer B'
  await page.goto(origin+'/#/questions')
  await page.reload()
  const search=page.getByLabel('Tìm câu hỏi',{exact:true})
  await search.fill('hoa don')
  await page.waitForURL(/keyword=hoa\+don/)
  await page.getByRole('combobox',{name:'Trạng thái phản hồi'}).click()
  await page.getByRole('option',{name:'Đã phản hồi',exact:true}).click()
  await text('Không tìm thấy câu hỏi phù hợp').waitFor()
  await page.getByRole('combobox',{name:'Trạng thái phản hồi'}).click()
  await page.getByRole('option',{name:'Chưa phản hồi',exact:true}).click()
  await button('Trang sau').click()
  await page.waitForURL(/page=2/)
  await fits()
  await text('Lỗi hóa đơn').click()
  await page.locator('.qa-back').click()
  await page.waitForURL(/questions\?.*page=2/)
  assert.equal(await search.inputValue(),'hoa don')
  await search.fill('broken')
  await text('Không tải được dữ liệu').waitFor()
  await search.fill('missing')
  await text('Không tìm thấy câu hỏi phù hợp').waitFor()
  await button('Xóa bộ lọc').click()
  await text('Lỗi hóa đơn').waitFor()
  saved.status='answered'
  saved.articles=[{code:1000,title:'Khắc phục lỗi hóa đơn'}]
  await text('Lỗi hóa đơn').click()
  await text('Đã phản hồi').waitFor()
  assert.match(await text('Khắc phục lỗi hóa đơn').getAttribute('href'),/articles\/1000$/)
  assert.deepEqual(errors,[])
}
