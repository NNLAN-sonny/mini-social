import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandler } from '../supabase/functions/api/core.ts'

const origin = 'https://example.github.io'
const address = 'https://project.supabase.co/functions/v1/api/'
const config = { url: 'https://project.supabase.co', key: 'sb_publishable_test', origins: [origin] }
function req(path = 'articles', init = {}) {
  return new Request(address + path, { ...init, headers: { Origin: origin, Authorization: 'Bearer user-token', ...init.headers } })
}
const unexpected = async () => { throw new Error('Upstream must not be called') }

test('article list and publication expose Auth/RPC/Edge durations without private data', async () => {
  for (const [path, method] of [['articles?pageSize=20', 'GET'], ['admin/articles/1000/publish', 'POST']]) {
    const handler = createHandler(config, {fetch: async url => {
      await new Promise(resolve => setTimeout(resolve, 5))
      return url.endsWith('/auth/v1/user') ? Response.json({id:'private-user'})
        : Response.json({status:200,body:{items:[]}})
    }})
    const response = await handler(req(path,{method}))
    const header = response.headers.get('Server-Timing')
    assert.match(header,/auth;dur=[0-9.]+/)
    assert.match(header,/rpc;dur=[0-9.]+/)
    assert.match(header,/edge;dur=[0-9.]+/)
    assert.doesNotMatch(header,/private-user|user-token|articles/)
    assert.match(response.headers.get('Access-Control-Expose-Headers'),/Server-Timing/)
    assert.deepEqual(await response.json(),{items:[]})
  }
})

test('auth/me reaches the same authenticated RPC for public and runtime URL prefixes', async () => {
  for (const prefix of ['/functions/v1/api/', '/api/']) {
    const calls = []
    const handler = createHandler(config, { fetch: async (url, init) => {
      calls.push({ url, init })
      if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      assert.equal(JSON.parse(init.body).p_path, 'auth/me')
      return Response.json({ status: 200, body: { id: 'user-1' } })
    } })
    const response = await handler(new Request('https://project.supabase.co' + prefix + 'auth/me', {
      headers: { Origin: origin, Authorization: 'Bearer user-token' },
    }))
    assert.equal(response.status, 200)
    assert.equal(calls.length, 2)
    assert.ok(calls[0].url.endsWith('/auth/v1/user'))
    assert.equal(calls[1].init.headers.Authorization, 'Bearer user-token')
  }
})

test('unrelated function paths stay rejected before upstream calls', async () => {
  const response = await createHandler(config, { fetch: unexpected })(new Request('https://project.supabase.co/other/auth/me', {
    headers: { Origin: origin, Authorization: 'Bearer user-token' },
  }))
  assert.equal(response.status, 404)
})

test('CORS rejects another origin before making upstream requests', async () => {
  const response = await createHandler(config, { fetch: unexpected })(req('articles', { headers: { Origin: 'https://evil.example' } }))
  assert.equal(response.status, 403)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null)
})
test('preflight permits only the configured origin without requiring login', async () => {
  const response = await createHandler(config, { fetch: unexpected })(req('articles', { method: 'OPTIONS', headers: { Authorization: '' } }))
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
  assert.equal(response.headers.get('Access-Control-Allow-Credentials'), null)
})
test('missing bearer token cannot reach RPC', async () => {
  assert.equal((await createHandler(config, { fetch: unexpected })(req('articles', { headers: { Authorization: '' } }))).status, 401)
})
test('invalid JSON fails before Auth/RPC and multipart is refused', async () => {
  const handler = createHandler(config, { fetch: unexpected })
  assert.equal((await handler(req('admin/articles/1000/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }))).status, 400)
  assert.equal((await handler(req('files', { method: 'POST', headers: { 'Content-Type': 'multipart/form-data' }, body: 'x' }))).status, 415)
})
test('request body limit is enforced while reading, without trusting Content-Length', async () => {
  const handler = createHandler(config, { fetch: unexpected })
  const response = await handler(req('admin/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'a'.repeat(1_048_577) }))
  assert.equal(response.status, 413)
})
test('user-token is verified and forwarded; unpinned filter stays distinct', async () => {
  const calls = []
  const handler = createHandler(config, { fetch: async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'user-id' })
    return Response.json({ status: 200, body: { items: [], total: 0 } })
  } })
  const response = await handler(req('admin/articles?unpinnedOnly=true&state=published'))
  assert.equal(response.status, 200)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].init.headers.Authorization, 'Bearer user-token')
  const payload = JSON.parse(calls[1].init.body)
  assert.deepEqual(payload.p_query, { unpinnedOnly: 'true', state: 'published' })
  assert.equal(payload.p_path, 'admin/articles')
  assert.match(response.headers.get('Cache-Control'), /no-store/)
})
test('invalid JWT is rejected even if the gateway was reached', async () => {
  let calls = 0
  const handler = createHandler(config, { fetch: async () => { calls++; return new Response(null, { status: 401 }) } })
  assert.equal((await handler(req())).status, 401)
  assert.equal(calls, 1)
})
test('duplicate query fields are rejected', async () => {
  const handler = createHandler(config, { fetch: async () => Response.json({ id: 'user-id' }) })
  assert.equal((await handler(req('articles?pinnedOnly=true&pinnedOnly=false'))).status, 422)
})
test('business errors preserve safe status while internal failures are sanitized', async () => {
  for (const [error, expected, code] of [
    [{ code: 'PT409', message: 'concurrency_conflict' }, 409, 'concurrency_conflict'],
    [{ code: '42P01', message: 'private_table secret stack' }, 503, 'database_unavailable'],
    [{ code: 'PT501', message: 'migration_pending' }, 501, 'migration_pending'],
  ]) {
    const handler = createHandler(config, { fetch: async url => url.endsWith('/auth/v1/user')
      ? Response.json({ id: 'user-id' }) : Response.json(error, { status: 400 }) })
    const response = await handler(req())
    assert.equal(response.status, expected)
    assert.equal((await response.json()).code, code)
  }
})
