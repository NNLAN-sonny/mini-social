// Local browser fixture: all Auth traffic is intercepted; never tries real credentials.
module.exports = async function run(page) {
  const origin='http://localhost:5173'
  await page.unrouteAll({behavior:'wait'})
  await page.context().unrouteAll({behavior:'wait'})
  let mode='auth-network'
  await page.context().route('https://*.supabase.co/**',async route=>{
    const url=new URL(route.request().url())
    const headers={'Access-Control-Allow-Origin':origin}
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{...headers,'Access-Control-Allow-Headers':'apikey,authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}})
    if(url.pathname==='/auth/v1/token') {
      if(mode==='auth-network')return route.abort('failed')
      if(mode==='credentials')return route.fulfill({status:400,json:{error:'invalid_grant'},headers})
      return route.fulfill({status:200,json:{access_token:'fixture-only',refresh_token:'fixture-refresh',expires_in:3600},headers})
    }
    if(url.pathname.endsWith('/auth/me'))return route.abort('failed')
    return route.fulfill({status:204,headers})
  })
  for(const [scenario,message] of [
    ['auth-network','Không kết nối được dịch vụ đăng nhập.'],
    ['profile-network','Đã xác thực tài khoản nhưng chưa kết nối được ứng dụng.'],
    ['credentials','Email hoặc mật khẩu không hợp lệ.'],
  ]) {
    mode=scenario
    await page.goto(origin+'/#/login')
    await page.getByLabel('Email',{exact:true}).fill('connection-check@fixture.invalid')
    await page.getByLabel('Mật khẩu',{exact:true}).fill('Fixture-only-password-123!')
    await page.getByRole('button',{name:'Đăng nhập',exact:true}).click()
    await page.getByRole('alert').filter({hasText:message}).waitFor()
  }
  await page.context().unrouteAll({behavior:'wait'})
  await page.goto(origin+'/#/login')
  return {passed:true,checks:['Auth network error','application network/CORS error after Auth','invalid credentials remain distinct']}
}
