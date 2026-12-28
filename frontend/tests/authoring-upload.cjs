// Frontend-only regression. Use a disposable page; Auth/API/Storage responses are mocked.
module.exports = async function run(page) {
  page.setDefaultTimeout(7000)
  const origin='http://localhost:5173'
  const check=(value,message)=>{if(!value)throw new Error(message)}
  const user={id:'upload-fixture',loginName:'upload@fixture.invalid',displayName:'Admin kiểm thử',role:'Admin',mustChangePassword:false}
  const blank={type:'doc',content:[{type:'paragraph'}]}
  let article={code:1000,state:'draft',articleVersion:'v1',currentPublicSummary:null,draft:{id:'draft-upload',draftVersion:'v1',title:'',descriptionDoc:blank,resolutionDoc:blank,richTextVersion:1,
    metadata:{productId:null,moduleId:null,tagIds:[],appliedVersions:null,errorCodes:[],alternativePhrases:[]},attachmentRefs:[]}}
  let uploadFails=true,uploads=0,creates=0,publishes=0,processing=false,processingReady=false,saveFails=false,holdSave=false
  const heldUploads=new Map()
  let releaseSave,saveEntered
  const attachmentId='e0000000-0000-4000-8000-000000000001'
  await page.unrouteAll({behavior:'wait'})
  await page.context().unrouteAll({behavior:'wait'})
  await page.context().route('https://*.supabase.co/**',async route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname.split('/functions/v1/api/')[1]
    const json=(body,status=200)=>route.fulfill({status,json:body,headers:{'Access-Control-Allow-Origin':origin}})
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,idempotency-key','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'}})
    if(url.pathname==='/auth/v1/token')return json({access_token:'fixture-only',refresh_token:'fixture-refresh',expires_in:3600})
    if(path==='auth/me')return json(user)
    if(path==='catalog')return json({products:[],modules:[],tags:[],publishers:[]})
    if(path?.startsWith('admin/catalog/')||path==='admin/search-aliases')return json({items:[],total:0})
    if(path==='articles'||path==='admin/articles'&&request.method()==='GET')return json({items:[],total:0,page:1,pageSize:20})
    if(path==='admin/articles'&&request.method()==='POST'){creates++;article.draft.title=request.postDataJSON().title;return json(article,201)}
    if(path==='admin/articles/1000/draft'&&request.method()==='PUT'){
      if(saveFails)return json({title:'database_unavailable'},503)
      if(holdSave){saveEntered?.();await new Promise(resolve=>{releaseSave=resolve})}
      const body=request.postDataJSON();article={...article,articleVersion:'v2',draft:{...article.draft,...body,draftVersion:'v2'}};return json(article)
    }
    if(path==='admin/articles/1000/attachments'){
      uploads++
      check(request.headers()['content-type'].startsWith('multipart/form-data;'),'Upload uses multipart with browser boundary')
      if(uploadFails)return json({code:'database_unavailable',title:'database_unavailable'},503)
      const name=/filename="([^"]+)"/.exec(request.postData()??'')?.[1]??''
      if(name==='dang-tai.txt'||name==='bo-khi-dang-tai.txt')await new Promise(resolve=>heldUploads.set(name,resolve))
      return json({id:attachmentId.slice(0,-3)+String(uploads).padStart(3,'0'),status:processing?'pending':'ready',mime:'text/plain'},202).catch(()=>{})
    }
    if(path?.startsWith('admin/articles/1000/attachments/'))return json({id:path.split('/').at(-1),status:processingReady?'ready':'pending',mime:'text/plain'})
    if(path==='admin/articles/1000/publish'){publishes++;return json({code:1000})}
    if(path==='admin/articles/1000')return json(article)
    if(path==='articles/1000')return json({code:1000,title:article.draft.title,publishedByDisplayName:user.displayName,publishedAt:new Date().toISOString(),revisionId:'r1',revisionNumber:1,
      product:null,module:null,tags:[],appliedVersions:null,errorCodes:[],descriptionDoc:article.draft.descriptionDoc,resolutionDoc:article.draft.resolutionDoc,
      attachments:article.draft.attachmentRefs.map(ref=>({name:ref.name,mime:ref.mime,section:ref.section,caption:ref.caption,contentUrl:'/api/v1/files/'+ref.attachmentId+'/content'}))})
    if(path?.startsWith('files/'))return route.fulfill({status:200,body:'Tệp mô phỏng',contentType:'text/plain',headers:{'Access-Control-Allow-Origin':origin}})
    return json({title:'Unexpected fixture request: '+path},501)
  })
  try {
    await page.setViewportSize({width:1440,height:1000})
    await page.goto(origin)
    await page.locator('input[type="email"], a[href*="admin/articles"]').first().waitFor()
    if(await page.getByLabel('Email',{exact:true}).isVisible()){
      await page.getByLabel('Email',{exact:true}).fill(user.loginName)
      await page.getByLabel('Mật khẩu',{exact:true}).fill('Fixture-only-password-123!')
      await page.getByRole('button',{name:'Đăng nhập',exact:true}).click()
    }
    await page.getByRole('link',{name:'Quản lý bài viết',exact:true}).click()
    await page.getByRole('link',{name:'Tạo bài',exact:true}).click()
    await page.getByRole('link',{name:'Hai phần riêng',exact:true}).click()
    await page.getByLabel('Tiêu đề',{exact:true}).fill('Bài thử đính kèm tệp')
    await page.getByRole('textbox',{name:'Mô tả lỗi',exact:true}).fill('Mô tả cần giữ khi upload lỗi.')
    await page.getByRole('textbox',{name:'Phương án xử lý',exact:true}).fill('Phương án cần giữ khi upload lỗi.')
    await page.getByRole('button',{name:'Xem trước',exact:true}).click()
    saveFails=true
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.getByText('database_unavailable',{exact:true}).waitFor()
    check(await page.locator('input[type="file"]').count()===0,'First-save failure keeps attachments unavailable')
    check(creates===1,'A failed save still keeps the allocated article instead of recreating it')
    await page.getByRole('dialog').getByRole('button',{name:'Đóng',exact:true}).click()
    saveFails=false
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.waitForURL('**/#/admin/articles/1000')
    await page.getByRole('heading',{name:'Xem trước bản nháp',exact:true}).waitFor()
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    await page.getByRole('heading',{name:'Soạn bài 1000',exact:true}).waitFor()
    const input=page.locator('input[type="file"]').first()
    await input.waitFor({state:'attached'})
    async function choose(name,section=0) {
      await page.locator('input[type="file"]').nth(section).evaluate((element,name)=>{
        const transfer=new DataTransfer();transfer.items.add(new File(['Nội dung tệp thử'],name,{type:'text/plain'}))
        element.files=transfer.files;element.dispatchEvent(new Event('change',{bubbles:true}))
      },name)
    }
    const fileRow=name=>page.getByRole('group',{name:'Tệp '+name,exact:true})
    async function previewBlocked(name) {
      await page.getByRole('button',{name:'Xem trước',exact:true}).click()
      await fileRow(name).waitFor()
      check(await page.getByRole('button',{name:'Xuất bản',exact:true}).isDisabled(),'Unresolved attachment blocks publication')
      check(await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).isDisabled(),'Cannot verify while files remain unresolved')
      check(publishes===0,'No publish request is sent for unresolved files')
    }
    await input.evaluate(element=>{
      const transfer=new DataTransfer();transfer.items.add(new File(['Nội dung tệp thử'],'huong-dan.txt',{type:'text/plain'}))
      element.files=transfer.files;element.dispatchEvent(new Event('change',{bubbles:true}))
    })
    await page.getByText('database_unavailable',{exact:false}).waitFor()
    check(await page.getByRole('textbox',{name:'Mô tả lỗi',exact:true}).innerText()==='Mô tả cần giữ khi upload lỗi.','Upload failure preserves article content')
    check(await page.getByRole('button',{name:'Lưu nháp',exact:true}).isEnabled(),'Upload failure must not permanently block draft saving')
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await fileRow('huong-dan.txt').getByText('Tải thất bại',{exact:false}).waitFor()
    await previewBlocked('huong-dan.txt')
    await page.screenshot({path:'N:/VACOM/social/mini-social/evidence/ux-ui/attachment-error-preview-current.png',fullPage:true})
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    uploadFails=false
    await page.getByRole('button',{name:'Thử lại',exact:true}).click()
    await page.getByRole('link',{name:'huong-dan.txt',exact:true}).waitFor()
    await fileRow('huong-dan.txt').getByText('Đã tải, chưa lưu vào bản nháp',{exact:true}).waitFor()
    saveFails=true
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.getByText('database_unavailable',{exact:true}).waitFor()
    await page.getByRole('dialog').getByRole('button',{name:'Đóng',exact:true}).click()
    await fileRow('huong-dan.txt').getByText('Đã tải, chưa lưu vào bản nháp',{exact:true}).waitFor()
    check(uploads===2,'Failed draft save does not upload the file again')
    saveFails=false
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.getByText('Đã lưu nháp',{exact:true}).waitFor()
    check(article.draft.attachmentRefs.length===1,'Attachment is saved once, only after successful upload')
    await fileRow('huong-dan.txt').getByText('Đã lưu vào bản nháp',{exact:true}).waitFor()
    processing=true
    await choose('cho-xu-ly.txt',1)
    await fileRow('cho-xu-ly.txt').getByText('Đang xử lý',{exact:false}).waitFor()
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.getByRole('link',{name:'Về quản lý bài',exact:true}).click()
    await page.getByRole('heading',{name:'Nội dung chưa lưu',exact:true}).waitFor()
    await page.getByRole('button',{name:'Ở lại',exact:true}).click()
    await fileRow('cho-xu-ly.txt').waitFor()
    await previewBlocked('cho-xu-ly.txt')
    await page.setViewportSize({width:1280,height:1000})
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Pending-file preview fits 1280px')
    await page.screenshot({path:'N:/VACOM/social/mini-social/evidence/ux-ui/attachment-processing-preview-current.png',fullPage:true})
    await page.setViewportSize({width:1440,height:1000})
    await fileRow('cho-xu-ly.txt').getByRole('button',{name:'Kiểm tra lại',exact:true}).click()
    await fileRow('cho-xu-ly.txt').getByText('Đang xử lý',{exact:false}).waitFor()
    check(article.draft.attachmentRefs.length===1,'Pending files are never sent as ready refs')
    processingReady=true
    await fileRow('cho-xu-ly.txt').getByRole('button',{name:'Kiểm tra lại',exact:true}).click()
    await fileRow('cho-xu-ly.txt').waitFor({state:'hidden'})
    check(await page.getByRole('button',{name:'Xuất bản',exact:true}).isDisabled(),'Ready file must still be saved before publication')
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.getByRole('heading',{name:'Xem trước bản nháp',exact:true}).waitFor()
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    await fileRow('cho-xu-ly.txt').getByText('Đã lưu vào bản nháp',{exact:true}).waitFor()
    processing=false

    // Explicitly discarding an error clears its publication block.
    uploadFails=true
    await choose('bo-tep-loi.txt')
    await fileRow('bo-tep-loi.txt').getByText('Tải thất bại',{exact:false}).waitFor()
    await previewBlocked('bo-tep-loi.txt')
    await fileRow('bo-tep-loi.txt').getByRole('button',{name:'Bỏ tệp',exact:true}).click()
    await fileRow('bo-tep-loi.txt').waitFor({state:'hidden'})
    check(await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).isEnabled(),'Discarded error no longer blocks verification')
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    await choose('loi-mot.txt')
    await fileRow('loi-mot.txt').getByText('Tải thất bại',{exact:false}).waitFor()
    await choose('loi-hai.txt',1)
    await fileRow('loi-hai.txt').getByText('Tải thất bại',{exact:false}).waitFor()
    await previewBlocked('loi-mot.txt')
    await fileRow('loi-mot.txt').getByRole('button',{name:'Bỏ tệp',exact:true}).click()
    check(await page.getByRole('button',{name:'Xuất bản',exact:true}).isDisabled(),'Removing one error does not clear other file blocks')
    await fileRow('loi-hai.txt').getByRole('button',{name:'Bỏ tệp',exact:true}).click()
    check(await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).isEnabled(),'All explicitly discarded errors release the block')
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    uploadFails=false

    // A ready response arriving during a draft save remains staged instead of being overwritten.
    await choose('dang-tai.txt')
    await fileRow('dang-tai.txt').getByText('Đang tải',{exact:false}).waitFor()
    await previewBlocked('dang-tai.txt')
    holdSave=true
    const saving=new Promise(resolve=>{saveEntered=resolve})
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await saving
    while(!heldUploads.has('dang-tai.txt'))await page.waitForTimeout(10)
    heldUploads.get('dang-tai.txt')()
    await page.getByRole('link',{name:'dang-tai.txt',exact:true}).waitFor()
    holdSave=false;releaseSave()
    await page.getByText('dang-tai.txt: Đã tải, chưa lưu vào bản nháp',{exact:true}).waitFor()
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    await fileRow('dang-tai.txt').getByText('Đã tải, chưa lưu vào bản nháp',{exact:true}).waitFor()
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await fileRow('dang-tai.txt').getByText('Đã lưu vào bản nháp',{exact:true}).waitFor()
    check(article.draft.attachmentRefs.length===3,'Late upload survives save without losing refs')
    await choose('bo-khi-dang-tai.txt')
    await fileRow('bo-khi-dang-tai.txt').getByText('Đang tải',{exact:false}).waitFor()
    while(!heldUploads.has('bo-khi-dang-tai.txt'))await page.waitForTimeout(10)
    await previewBlocked('bo-khi-dang-tai.txt')
    await fileRow('bo-khi-dang-tai.txt').getByRole('button',{name:'Bỏ tệp',exact:true}).click()
    heldUploads.get('bo-khi-dang-tai.txt')()
    await page.waitForTimeout(100)
    check(await page.getByRole('link',{name:'bo-khi-dang-tai.txt',exact:true}).count()===0,'Late response cannot reattach a discarded upload')
    check(await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).isEnabled(),'Discarding an active upload releases its block')
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    // Validation follows the visible form, not the last persisted revision.
    const resolution=page.getByRole('textbox',{name:'Phương án xử lý',exact:true})
    await resolution.click()
    await resolution.press('ControlOrMeta+A')
    await resolution.press('Backspace')
    check(!(await resolution.innerText()).trim(),'Resolution is empty in the visible editor')
    await page.getByRole('button',{name:'Xem trước',exact:true}).click()
    await page.getByRole('alert').filter({hasText:'Bổ sung: Phương án xử lý'}).waitFor()
    check(await page.getByRole('button',{name:'Lưu nháp',exact:true}).isEnabled(),'Incomplete current content can still be saved as a draft')
    await page.getByRole('button',{name:'Quay lại soạn',exact:true}).click()
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.getByText('Đã lưu nháp',{exact:true}).waitFor()
    await page.getByRole('textbox',{name:'Phương án xử lý',exact:true}).fill('Phương án mới có chữ, chưa lưu: đối chiếu kết quả trước khi tiếp tục.')
    await page.getByRole('button',{name:'Xem trước',exact:true}).click()
    check(await page.getByRole('alert').filter({hasText:'Bổ sung: Phương án xử lý'}).count()===0,'Filled preview does not report the old saved resolution as missing')
    await page.getByText('Nội dung hoặc tệp mới chưa được lưu.',{exact:false}).waitFor()
    check(await page.getByRole('button',{name:'Xuất bản',exact:true}).isDisabled(),'Unsaved complete content still requires a draft save')
    await page.getByRole('button',{name:'Lưu nháp',exact:true}).click()
    await page.getByText('Đã lưu nháp',{exact:true}).waitFor()
    await page.getByRole('heading',{name:'Xem trước bản nháp',exact:true}).waitFor()
    await page.getByRole('link',{name:'huong-dan.txt',exact:true}).waitFor()
    await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).check()
    await page.getByRole('button',{name:'Xuất bản',exact:true}).click()
    await page.getByRole('heading',{name:'Bài thử đính kèm tệp',exact:true}).waitFor()
    await page.getByRole('link',{name:'huong-dan.txt',exact:true}).waitFor()
    check(creates===1&&publishes===1,'Retry does not create duplicate articles or publish twice')
    return {passed:true,checks:['create/save before upload, preserving first-save preview','per-file states','save content with failed/pending upload','preview retains errors and blocks publication','retry attaches once','failed save preserves ready file','processing/status check','navigation guard with unresolved files','explicit discard including multiple errors','discard during upload ignores late response','late upload survives in-flight save','validation follows visible unsaved content in both directions','save from preview then publish retains files'],uploads}
  } catch(error) {
    throw new Error(error.message+'; UI: '+await page.locator('main').innerText())
  } finally {
    heldUploads.forEach(resolve=>resolve())
    releaseSave?.()
    await page.context().unrouteAll({behavior:'wait'})
    await page.close({runBeforeUnload:false})
  }
}
