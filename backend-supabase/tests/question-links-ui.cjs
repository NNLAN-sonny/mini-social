// Chromium smoke test. Pass a fresh disposable SQL fixture via rpc (see question-links-local.cjs).
const assert=require('node:assert/strict')
module.exports=async function run(page,rpc,origin='http://127.0.0.1:5192') {
  const project='https://questions-test.supabase.co'
  assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
  const calls=[],errors=[]
  let failOnce=true, conflict=false
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(base=>localStorage.setItem('vacom.supabase.session.'+base,JSON.stringify({
    access_token:'demo',refresh_token:'demo',expires_in:3600,expiresAt:Date.now()+3600000
  })),project)
  await page.route('https://*.supabase.co/**',async route=>{
    const req=route.request()
    const respond=(json,status=200)=>route.fulfill({json,status,headers:{'Access-Control-Allow-Origin':origin}})
    if(req.url()!==project+'/rest/v1/rpc/mini_social_api'){
      errors.push('Unexpected endpoint: '+req.url())
      return respond({},500)
    }
    const args=req.postDataJSON()
    calls.push(args)
    if(args.p_method==='PUT' && args.p_path.endsWith('/questions')) {
      if(failOnce){failOnce=false;return respond({},503)}
      if(conflict){conflict=false;return respond({code:'PT409',message:'concurrency_conflict'},409)}
    }
    try {return respond(await rpc(args))}
    catch(e){errors.push(e.message);return respond({},500)}
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const text=value=>page.getByText(value,{exact:true})
  const open=()=>page.getByRole('button',{name:/Liên kết câu hỏi/}).click()
  const modal=page.getByRole('dialog')
  const boxes=modal.getByRole('checkbox')
  const save=()=>button('Lưu liên kết').click()
  await page.goto(origin+'/#/admin/articles/new')
  await page.getByRole('combobox',{name:'Loại bài viết'}).click()
  await page.getByRole('option',{name:'Báo lỗi',exact:true}).click()
  await open()
  await boxes.first().check()
  await button('Trang sau').click()
  await text('Trang 2 / 2').waitFor()
  await boxes.first().check()
  const search=modal.getByLabel('Tìm câu hỏi')
  await search.fill('khong tim thay')
  await text('Không tìm thấy câu hỏi phù hợp.').waitFor()
  await search.fill('')
  await modal.getByRole('combobox',{name:'Trạng thái phản hồi'}).click()
  await page.getByRole('option',{name:'Đã phản hồi',exact:true}).click()
  await modal.getByRole('combobox',{name:'Trạng thái phản hồi'}).click()
  await page.getByRole('option',{name:'Chưa phản hồi',exact:true}).click()
  await text('Trang 1 / 2').waitFor()
  assert.ok(await boxes.first().isChecked())
  await text('Đã chọn 2 câu hỏi').waitFor()
  if(process.env.QUESTION_SCREENSHOT)await page.screenshot({path:process.env.QUESTION_SCREENSHOT})
  await save()
  await modal.getByRole('alert').waitFor()
  assert.ok(await boxes.first().isChecked())
  await save()
  await text('Đã lưu liên kết với 2 câu hỏi.').waitFor()
  const put=calls.find(c=>c.p_method==='PUT'&&c.p_path.endsWith('/questions'))
  const path=put.p_path.replace('/questions','')
  const code=path.split('/')[2]
  const before=await rpc({p_method:'GET',p_path:put.p_path})
  assert.equal(before.body.items.length,2)
  assert.ok(before.body.items.every(q=>q.status==='unanswered'))
  await open()
  assert.ok(await boxes.first().isChecked())
  await button('Bỏ chọn tất cả').click()
  await button('Hủy').click()
  await page.getByLabel('Tiêu đề',{exact:true}).fill('Hướng dẫn xử lý hóa đơn')
  await page.locator('.lab-rich-editor [contenteditable=true]').first().fill('Kiểm tra cấu hình hóa đơn và thông tin người mua.')
  await button('Lưu nháp').click()
  await page.waitForURL('**/'+path)
  await button('Xem trước').click()
  await page.getByLabel('Tôi đã kiểm tra nội dung.').check()
  await button('Xuất bản').click()
  await text('Câu hỏi liên quan (2)').waitFor()
  await page.locator('.linked-questions a').first().click()
  await text('Đã phản hồi').waitFor()
  await text('Hướng dẫn xử lý hóa đơn').click()
  await text('Câu hỏi liên quan (2)').waitFor()
  await page.goto(origin+'/#/'+path)
  await button('Soạn bản sửa').waitFor()
  const start=calls.length
  await open()
  await button('Bỏ chọn tất cả').click()
  conflict=true
  await save()
  await button('Tải lại liên kết').click()
  await text('Đã chọn 2 câu hỏi').waitFor()
  await button('Bỏ chọn tất cả').click()
  await save()
  await text('Đã bỏ tất cả liên kết.').waitFor()
  assert.ok(calls.slice(start).every(c=>c.p_method==='GET'||c.p_path===put.p_path))
  assert.equal((await rpc({p_method:'GET',p_path:'articles/'+code+'/questions'})).body.items.length,0)
  assert.equal((await rpc({p_method:'GET',p_path:'questions/'+before.body.items[0].code})).body.status,'unanswered')
  const revision=(await rpc({p_method:'GET',p_path:'articles/'+code})).body.revisionId
  await open()
  await page.setViewportSize({width:390,height:844})
  await boxes.first().check()
  assert.ok(await modal.evaluate(d=>d.scrollWidth<=d.clientWidth+1))
  await save()
  await text('Đã lưu liên kết với 1 câu hỏi.').waitFor()
  const linked=(await rpc({p_method:'GET',p_path:'articles/'+code+'/questions'},'viewer')).body.items
  assert.equal(linked.length,1)
  assert.equal(linked[0].status,'answered')
  assert.equal((await rpc({p_method:'GET',p_path:'articles/'+code})).body.revisionId,revision)
  assert.ok(calls.slice(start).every(c=>c.p_method==='GET'||c.p_path===put.p_path))
  await page.setViewportSize({width:1280,height:800})
  await button('Lưu trữ bài').click()
  await button('Xác nhận lưu trữ').click()
  await text('Đã lưu trữ bài '+code).waitFor()
  const archived=(await rpc({p_method:'GET',p_path:'questions/'+linked[0].code},'viewer')).body
  assert.equal(archived.status,'unanswered')
  assert.deepEqual(archived.articles,[])
  assert.deepEqual(errors,[])
}
