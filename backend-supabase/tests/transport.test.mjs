import test from 'node:test'
import assert from 'node:assert/strict'
import { createSupabaseTransport } from '../../frontend/src/lib/supabase-transport.ts'

const config = { url: 'https://project.supabase.co', key: 'sb_publishable_test' }
const user = { id: 'user-1', loginName: 'user@example.com', displayName: 'User', role: 'Viewer', mustChangePassword: false }
const tokens = { access_token: 'jwt', refresh_token: 'refresh', expires_in: 3600 }

test('Auth network failure is distinct from invalid credentials', async () => {
  const client=createSupabaseTransport(config,async()=>{throw new TypeError('Failed to fetch')})
  const response=await client.postAuth('login',{loginName:user.loginName,password:'fixture-password'})
  assert.equal(response.status,503)
  assert.equal((await response.json()).code,'auth_connection_failed')
  assert.equal((await client.request('articles')).status,401)
})

test('application CORS/network failure after Auth success clears the session and identifies the failed stage', async () => {
  const client=createSupabaseTransport(config,async url=>{
    if(url.includes('grant_type=password'))return Response.json(tokens)
    if(url.endsWith('auth/me'))throw new TypeError('Failed to fetch')
    return new Response(null,{status:204})
  })
  const response=await client.postAuth('login',{loginName:user.loginName,password:'fixture-password'})
  assert.equal(response.status,503)
  assert.equal((await response.json()).code,'application_connection_failed')
  assert.equal((await client.request('articles')).status,401)
})

test('application service outage is distinct from a forbidden profile', async () => {
  const client=createSupabaseTransport(config,async url=>url.includes('grant_type=password')?Response.json(tokens):new Response(null,{status:url.endsWith('auth/me')?503:204}))
  const response=await client.postAuth('login',{loginName:user.loginName,password:'fixture-password'})
  assert.equal(response.status,503)
  assert.equal((await response.json()).code,'application_service_unavailable')
  assert.equal((await client.request('articles')).status,401)
})

test('a secret key or non-HTTPS cloud URL cannot be bundled as a client configuration', () => {
  assert.throws(() => createSupabaseTransport({ ...config, key: 'sb_secret_bad' }))
  assert.throws(() => createSupabaseTransport({ ...config, url: 'http://project.supabase.co' }))
})
test('signed-out requests fail locally without network access', async () => {
  const client = createSupabaseTransport(config, async () => { throw new Error('Unexpected network') })
  assert.equal((await client.request('articles')).status, 401)
})
test('login maps Auth to the existing DTO, requests send bearer without cookies', async () => {
  const calls = []
  const client = createSupabaseTransport(config, async (url, init) => {
    calls.push({ url, init })
    if (url.includes('grant_type=password')) return Response.json(tokens)
    if (url.endsWith('auth/me')) return Response.json(user)
    return Response.json({ items: [] })
  })
  const result = await client.postAuth('login', { loginName: user.loginName, password: 'test-password' })
  assert.deepEqual(await result.json(), { user, mustChangePassword: false })
  await client.request('articles')
  assert.equal(calls.at(-1).init.headers.get('Authorization'), 'Bearer jwt')
  assert.equal(calls.at(-1).init.credentials, 'omit')
  assert.equal(calls.at(-1).init.cache, 'no-store')
})
test('Auth login success without an application profile does not leave a usable session', async () => {
  const client = createSupabaseTransport(config, async url => url.includes('grant_type=password')
    ? Response.json(tokens) : new Response(null, { status: url.endsWith('auth/me') ? 401 : 204 }))
  assert.equal((await client.postAuth('login', { loginName: user.loginName, password: 'test' })).status, 403)
  assert.equal((await client.request('articles')).status, 401)
})
test('logout revokes application before Auth and clears in-memory credentials', async () => {
  const paths = []
  const client = createSupabaseTransport(config, async url => {
    paths.push(url)
    if (url.includes('grant_type=password')) return Response.json(tokens)
    if (url.endsWith('auth/me')) return Response.json(user)
    return new Response(null, { status: 204 })
  })
  await client.postAuth('login', { loginName: user.loginName, password: 'test' })
  assert.equal((await client.postAuth('logout')).status, 204)
  assert.ok(paths.at(-2).endsWith('/functions/v1/api/auth/logout'))
  assert.ok(paths.at(-1).endsWith('/auth/v1/logout?scope=local'))
  assert.equal((await client.request('articles')).status, 401)
})
test('concurrent requests share one token refresh', async () => {
  let refreshes = 0
  const client = createSupabaseTransport(config, async url => {
    if (url.includes('grant_type=password')) return Response.json({ ...tokens, expires_in: 1 })
    if (url.includes('grant_type=refresh_token')) { refreshes++; return Response.json(tokens) }
    if (url.endsWith('auth/me')) return Response.json(user)
    return Response.json({ items: [] })
  })
  await client.postAuth('login', { loginName: user.loginName, password: 'test' })
  await Promise.all([client.request('articles'), client.request('catalog')])
  assert.equal(refreshes, 1)
})
test('signed-out password changes cannot reach the server', async () => {
  const client = createSupabaseTransport(config, async () => { throw new Error('Unexpected network') })
  assert.equal((await client.postAuth('change-password')).status, 401)
})

test('password change rotates login and returns the existing user DTO', async () => {
  let logins=0
  const client=createSupabaseTransport(config,async(url,init)=>{
    if(url.includes('grant_type=password')){
      logins++
      assert.equal(JSON.parse(init.body).password,logins===1?'old-password':'new-password-123')
      return Response.json(tokens)
    }
    if(url.endsWith('/auth/change-password'))return Response.json({user,relogin:true})
    return Response.json(user)
  })
  await client.postAuth('login',{loginName:user.loginName,password:'old-password'})
  const response=await client.postAuth('change-password',{currentPassword:'old-password',newPassword:'new-password-123'})
  assert.equal(response.status,200);assert.deepEqual(await response.json(),user);assert.equal(logins,2)
})

test('refresh rejected by Auth becomes signed-out instead of using an expired token', async () => {
  const client = createSupabaseTransport(config, async url => {
    if (url.includes('grant_type=password')) return Response.json({ ...tokens, expires_in: 1 })
    if (url.includes('grant_type=refresh_token')) return new Response(null, { status: 400 })
    throw new Error('An expired token must not reach the gateway')
  })
  assert.equal((await client.postAuth('login', { loginName: user.loginName, password: 'test' })).status, 401)
  assert.equal((await client.request('articles')).status, 401)
})

test('a superseded login cannot finish under the next login generation', async () => {
  let release
  let started
  const ready = new Promise(resolve => { started = resolve })
  const delayed = new Promise(resolve => { release = resolve })
  const client = createSupabaseTransport(config, async url => {
    if (url.includes('grant_type=password')) return Response.json({ ...tokens, expires_in: 1 })
    if (url.includes('grant_type=refresh_token')) { started(); await delayed; return Response.json(tokens) }
    if (url.endsWith('auth/me')) return Response.json(user)
    return new Response(null, { status: 204 })
  })
  const first = client.postAuth('login', { loginName: user.loginName, password: 'test' })
  await ready
  // A second login invalidates the generation while refresh is in flight.
  const second = client.postAuth('login', { loginName: user.loginName, password: 'test' })
  release()
  await Promise.all([first, second])
  // The superseded login must never report success for the new generation.
  assert.equal((await first).status, 401)
  assert.equal((await second).status, 200)
})
