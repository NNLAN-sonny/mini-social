// Frontend regression for NT-01/02/03, UX-01 and modal confirmations. No cloud writes.
module.exports = async function run(page) {
  page.setDefaultTimeout(7000)
  const origin='http://localhost:5173'
  const check=(value,message)=>{if(!value)throw Error(message)}
  const doc=text=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]})
  const user={id:'ux-admin',loginName:'admin@fixture.invalid',displayName:'Admin nghiệm thu',role:'Admin',mustChangePassword:false}
  const metadata={productId:null,moduleId:null,tagIds:[],appliedVersions:null,errorCodes:[],alternativePhrases:[]}
  const revision={code:1000,title:'Hướng dẫn đã xuất bản',descriptionDoc:doc('Triệu chứng cần kiểm tra.'),resolutionDoc:doc('Đối chiếu kết quả trước khi tiếp tục.'),
    revisionId:'revision-1',revisionNumber:1,publishedByDisplayName:user.displayName,publishedAt:new Date().toISOString(),verifiedAt:null,pinnedAt:null,
    product:null,module:null,tags:[],appliedVersions:null,errorCodes:[],attachments:[]}
  let article={code:1000,state:'published',articleVersion:'v1',draft:null,currentPublicSummary:{title:revision.title}}
  let published=structuredClone(revision),holdSave=false,releaseSave,saveEntered,saveFails=false,conflict=false,archiveFails=true,publishFails=true
  let saves=0,publishes=0,archives=0,restores=0,discards=0,accountCreates=0
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const account={...user,isActive:true,rowVersion:'v1',createdAt:new Date().toISOString(),temporaryPasswordExpiresAt:null,lockoutUntil:null}
  const accounts=[account,{...account,id:'existing-viewer',role:'Viewer',loginName:'EXISTING@fixture.invalid',displayName:'Viewer có sẵn'}]
  const newDraft=()=>({id:'draft-1',draftVersion:'v1',title:published.title,descriptionDoc:published.descriptionDoc,resolutionDoc:published.resolutionDoc,richTextVersion:1,metadata,attachmentRefs:[]})
  await page.context().route('https://*.supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url()),api=url.pathname.split('/functions/v1/api/')[1]
    const json=(data,status=200)=>route.fulfill({status,json:data,headers:{'Access-Control-Allow-Origin':origin}})
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,idempotency-key','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'}})
    if(url.pathname==='/auth/v1/token')return json({access_token:'fixture-only',refresh_token:'fixture-refresh',expires_in:3600})
    if(api==='auth/me')return json(user)
    if(api==='catalog')return json({products:[],modules:[],tags:[],publishers:[]})
    if(api?.startsWith('admin/catalog/')||api==='admin/search-aliases')return json({items:[],total:0})
    if(api==='articles')return json({items:[],total:0,page:1,pageSize:20})
    if(api==='articles/1000')return json(published)
    if(api==='admin/articles')return json({items:[{code:1000,title:published.title,state:article.state,hasDraft:!!article.draft,pinnedAt:null,articleVersion:article.articleVersion}],total:1,page:1,pageSize:20})
    if(api==='admin/articles/1000/draft/from-current'){
      article={...article,draft:newDraft()};return json(article)
    }
    if(api==='admin/articles/1000/draft'&&req.method()==='PUT'){
      saves++
      if(holdSave){saveEntered?.();await new Promise(resolve=>{releaseSave=resolve})}
      if(saveFails)return json({title:'Dịch vụ lưu tạm gián đoạn.'},503)
      if(conflict){conflict=false;article.draft={...article.draft,title:'Bản đã lưu bởi Admin khác'};return json({code:'concurrency_conflict',title:'Bản nháp đã thay đổi.'},409)}
      article={...article,articleVersion:'v'+saves,draft:{...article.draft,...req.postDataJSON(),draftVersion:'v'+saves}};return json(article)
    }
    if(api==='admin/articles/1000/draft'&&req.method()==='DELETE'){
      discards++;article={...article,draft:null};return route.fulfill({status:204})
    }
    if(api==='admin/articles/1000/publish'){
      publishes++
      if(publishFails){publishFails=false;return json({title:'Chưa thể xuất bản. Thử lại sau.'},503)}
      published={...published,...article.draft,revisionNumber:published.revisionNumber+1}
      article={...article,state:'published',draft:null,currentPublicSummary:{title:published.title}}
      return json({code:1000})
    }
    if(api==='admin/articles/1000/archive'){
      archives++
      if(archiveFails){archiveFails=false;return json({title:'Dịch vụ lưu trữ tạm gián đoạn.'},503)}
      article={...article,state:'archived',draft:null};return json(article)
    }
    if(api==='admin/articles/1000/revisions')return json({items:[revision],total:1,page:1,pageSize:20})
    if(api==='admin/articles/1000/revisions/revision-1')return json(revision)
    if(api==='admin/articles/1000/draft/from-revision/revision-1'){
      restores++;article={...article,draft:{...newDraft(),title:revision.title}};return json(article)
    }
    if(api==='admin/articles/1000')return json(article)
    if(api==='admin/users'&&req.method()==='POST'){
      accountCreates++
      const body=req.postDataJSON()
      if(body.loginName==='race@fixture.invalid')return json({title:'auth_account_update_failed'},400)
      if(body.loginName==='unknown@fixture.invalid')return json({title:'auth_account_update_failed'},503)
      const created={...account,...body,id:'created-viewer',mustChangePassword:true};accounts.push(created)
      return json({account:created,temporaryPassword:'Fixture-only-temporary-password',expiresAt:new Date(Date.now()+86400000).toISOString()},201)
    }
    if(api==='admin/users'){
      const q=(url.searchParams.get('q')??'').toLowerCase()
      const items=accounts.filter(item=>item.loginName.toLowerCase().includes(q))
      return json({items,total:items.length,page:1,pageSize:20})
    }
    return json({title:'Unexpected fixture request: '+api},501)
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const dialog=()=>page.getByRole('dialog')
  const title=()=>page.getByRole('textbox',{name:'Tiêu đề',exact:true})
  async function assertModal(name){
    await page.getByRole('dialog',{name,exact:true}).waitFor()
    check(await dialog().evaluate(el=>el.matches(':modal')),'Confirmation must use the browser modal top layer')
    check(await dialog().evaluate(el=>el.contains(document.activeElement)),'Focus must enter the modal')
    const bounds=await dialog().boundingBox(),size=page.viewportSize()
    check(bounds.y>=0&&bounds.y+bounds.height<=size.height+1,'Modal remains visible when the page is scrolled')
  }
  try {
    await page.setViewportSize({width:1440,height:1000})
    await page.goto(origin+'/#/login')
    await page.getByLabel('Email',{exact:true}).fill(user.loginName)
    await page.getByLabel('Mật khẩu',{exact:true}).fill('Fixture-only-password')
    await button('Đăng nhập').click()
    await page.getByRole('link',{name:'Quản lý bài viết',exact:true}).click()
    await page.getByRole('link',{name:'Soạn bản sửa bài 1000',exact:true}).click()
    await button('Tạo bản nháp').waitFor()
    check(await page.getByText('Bạn đang sửa bản nháp; người đọc vẫn xem bản đã xuất bản.',{exact:true}).count()===0,'Published article without draft must not claim editing')
    await page.getByText('Đã xuất bản',{exact:true}).waitFor()
    await button('Tạo bản nháp').click()
    await title().fill('Nội dung mới cần xuất bản')
    await button('Xem trước').click()
    await button('Lưu nháp').click()
    await page.getByText('Đã lưu nháp',{exact:true}).waitFor()
    await page.getByRole('heading',{name:'Xem trước bản nháp',exact:true}).waitFor()
    await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).check()
    holdSave=true
    const saving=new Promise(resolve=>{saveEntered=resolve})
    await button('Lưu nháp').click();await saving
    check(await button('Xuất bản').isDisabled(),'Publication must wait for an active save even with a clean form')
    holdSave=false;releaseSave()
    await page.getByText('Đã lưu nháp',{exact:true}).waitFor()
    await button('Xuất bản').scrollIntoViewIfNeeded()
    await page.screenshot({path:'N:/VACOM/social/mini-social/evidence/ux-ui/acceptance-preview-saved.png'})
    await button('Xuất bản').click()
    await assertModal('Thao tác chưa thành công')
    await button('Đóng').click()
    check(await page.getByRole('heading',{name:'Xem trước bản nháp',exact:true}).count()===1,'Failed publication preserves preview')
    await button('Xuất bản').click()
    await page.waitForURL('**/#/articles/1000')
    await page.getByRole('heading',{name:published.title,exact:true}).waitFor()
    await page.goto(origin+'/#/admin/articles/1000')
    await button('Tạo bản nháp').click()
    await title().fill('Nội dung chưa lưu phải được giữ')
    saveFails=true
    await button('Xem trước').click();await button('Lưu nháp').click()
    await assertModal('Chưa thể lưu thay đổi')
    await button('Đóng').click();saveFails=false
    await button('Quay lại soạn').click()
    check(await title().inputValue()==='Nội dung chưa lưu phải được giữ','Failed save preserves form')
    await page.setViewportSize({width:1280,height:900})
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
    await page.getByRole('link',{name:'Danh mục',exact:true}).click()
    await assertModal('Nội dung chưa lưu')
    await page.keyboard.press('Shift+Tab')
    check(await dialog().evaluate(el=>el.contains(document.activeElement)),'Tab navigation stays inside modal')
    await page.screenshot({path:'N:/VACOM/social/mini-social/evidence/ux-ui/acceptance-unsaved-modal.png'})
    await page.keyboard.press('Escape')
    await dialog().waitFor({state:'hidden'})
    check(await title().inputValue()==='Nội dung chưa lưu phải được giữ','Escape cancels navigation and preserves form')
    await page.getByRole('link',{name:'Danh mục',exact:true}).click();await button('Ở lại').click()
    await button('Hủy nháp').click();await assertModal('Hủy bản nháp?');await page.keyboard.press('Escape')
    check(discards===0,'Canceling discard must not send DELETE')
    conflict=true
    await button('Lưu nháp').click();await assertModal('Bản nháp đã thay đổi')
    await button('Đóng để đối chiếu').click()
    check(await title().inputValue()==='Nội dung chưa lưu phải được giữ','Conflict must not overwrite local form')
    await button('Xem xung đột bản nháp').click();await button('Tải lại bản đã lưu').click()
    await assertModal('Bỏ thay đổi để tải lại?')
    await button('Xác nhận tải lại nháp').click()
    await page.getByRole('textbox',{name:'Tiêu đề',exact:true}).filter({visible:true}).waitFor()
    check(await title().inputValue()==='Bản đã lưu bởi Admin khác','Confirmed reload adopts server content')
    await button('Lưu trữ bài').click();await assertModal('Lưu trữ bài 1000?')
    await page.getByRole('textbox',{name:'Mã bài thay thế (tùy chọn)',exact:true}).fill('#1001')
    await button('Xác nhận lưu trữ').click()
    await dialog().getByRole('alert').waitFor();check(archives===0,'Invalid replacement must not send archive request')
    await page.getByRole('textbox',{name:'Mã bài thay thế (tùy chọn)',exact:true}).fill('1001')
    await button('Xác nhận lưu trữ').click()
    await dialog().getByText('Dịch vụ lưu trữ tạm gián đoạn.',{exact:true}).waitFor()
    check(article.state==='published','Archive error must not report success or change state')
    await button('Xác nhận lưu trữ').click();await assertModal('Đã lưu trữ bài 1000')
    await button('Đóng').click()
    await page.getByText('Đã lưu trữ',{exact:true}).waitFor()
    check(await button('Tạo bản nháp').count()===0,'Archived article must offer restoration instead of a dead create button')
    await page.screenshot({path:'N:/VACOM/social/mini-social/evidence/ux-ui/acceptance-archived-state.png'})
    await page.getByRole('link',{name:'Chọn phiên bản để phục hồi',exact:true}).click()
    await page.getByRole('link',{name:'Phiên bản 1',exact:true}).click()
    await button('Phục hồi thành nháp').click();await assertModal('Phục hồi thành nháp?')
    await button('Hủy').click();check(restores===0,'Cancel restoration must not write')
    await button('Phục hồi thành nháp').click();await button('Xác nhận phục hồi thành nháp').click()
    await page.waitForURL('**/#/admin/articles/1000')
    await button('Xem trước').click()
    await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung.'}).check()
    check(await button('Xuất bản').isDisabled(),'Archived article still requires explicit restore confirmation')
    await page.getByRole('checkbox',{name:'Tôi xác nhận phục hồi bài.'}).check()
    await button('Xuất bản').click();await page.waitForURL('**/#/articles/1000')
    await page.getByRole('heading',{name:published.title,exact:true}).waitFor()
    await page.goto(origin+'/#/admin/articles/1000');await button('Tạo bản nháp').click()
    await title().waitFor()
    await page.getByRole('link',{name:'Lịch sử phiên bản',exact:true}).click()
    await page.getByRole('link',{name:'Phiên bản 1',exact:true}).click()
    await button('Phục hồi thành nháp').click();await button('Xác nhận phục hồi thành nháp').click()
    await assertModal('Chưa thể phục hồi phiên bản')
    check(restores===1,'Existing draft prevents restoration from overwriting it')
    await button('Đóng').click()
    await page.getByRole('link',{name:'Mở bản nháp hiện tại',exact:true}).click()
    await title().waitFor()
    await button('Hủy nháp').click();await button('Xác nhận hủy nháp').click()
    await page.waitForURL('**/#/admin/articles');check(discards===1,'Confirm discard sends a single DELETE')

    await page.getByRole('link',{name:'Quản lý tài khoản',exact:true}).click()
    async function fillAccount(email){
      await button('Cấp tài khoản').click()
      await page.getByRole('textbox',{name:'Tên hiển thị',exact:true}).fill('Viewer nghiệm thu')
      await page.getByRole('textbox',{name:'Email',exact:true}).fill(email)
      await page.getByRole('radio',{name:'Viewer',exact:true}).check()
      await button('Tiếp tục').click();await button('Xác nhận cấp tài khoản').click()
    }
    await fillAccount('existing@fixture.invalid')
    await dialog().getByText('Email này đã có tài khoản. Kiểm tra danh sách hoặc dùng email khác.',{exact:true}).waitFor()
    check(accountCreates===0,'Known duplicate email is caught before create, ignoring case')
    await page.screenshot({path:'N:/VACOM/social/mini-social/evidence/ux-ui/acceptance-duplicate-email.png'})
    await button('Quay lại').click();await button('Hủy').click()
    await fillAccount('race@fixture.invalid')
    await dialog().getByText('Chưa thể cập nhật tài khoản. Kiểm tra email, trạng thái tài khoản và thử lại.',{exact:true}).waitFor()
    check(!(await dialog().innerText()).includes('auth_account_update_failed'),'Generic API error must not leak technical code or claim duplicate')
    await button('Quay lại').click();await button('Hủy').click()
    await fillAccount('unknown@fixture.invalid')
    await assertModal('Thông báo tài khoản')
    await dialog().getByText('Chưa nhận được kết quả. Kiểm tra danh sách trước khi thực hiện lại.',{exact:true}).waitFor()
    await button('Đóng').click()
    await fillAccount('new@fixture.invalid')
    await page.getByRole('textbox',{name:'Mật khẩu tạm',exact:true}).waitFor()
    check(accountCreates===3,'Successful create still runs once after failed attempts')
    await button('Đóng').click()
    await page.goto(origin+'/#/admin/articles/1000');await button('Tạo bản nháp').click()
    await title().fill('Thay đổi chủ động bỏ khi rời trang')
    await page.getByRole('link',{name:'Danh mục',exact:true}).click()
    await assertModal('Nội dung chưa lưu');await button('Rời trang').click()
    await page.getByRole('heading',{name:'Danh mục',exact:true}).waitFor()
    check(page.url().includes('/admin/catalog'),'Confirmed navigation reaches the requested page')
    check(errors.length===0,'No page runtime errors: '+errors.join('; '))
    return {passed:true,saves,publishes,archives,restores,discards,accountCreates,checks:['preview save stays in preview','save in progress blocks publication','save/publish failure modals preserve content','published state without false draft notice','modal focus and Escape at 1280px','navigation cancel and confirm','discard cancel and confirm','conflict compare and confirmed reload','archive validation/error/retry/success and persistent state','restore cancel, publish and existing-draft protection','duplicate email and generic server error','unknown account result popup','successful account create']}
  } catch(error){throw Error(error.message+'; UI: '+await page.locator('body').innerText())}
  finally{releaseSave?.();await page.context().unrouteAll({behavior:'wait'});await page.close({runBeforeUnload:false})}
}
