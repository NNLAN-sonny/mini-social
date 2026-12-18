import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const env = process.env
const base = new URL('/api/v1/', env.TEST_API)
assert(['localhost', '127.0.0.1'].includes(base.hostname))
assert(/^draft-check-[a-f0-9]{32}$/.test(env.TEST_PREFIX))
async function session(loginName) {
  assert(loginName?.endsWith('@seed.example.invalid') && env.TEST_PASSWORD)
  const cookies = new Map()
  async function request(path, method = 'GET', body) {
    const headers = {}
    if (method !== 'GET') {
      const csrf = await (await request('auth/csrf')).json()
      headers[csrf.headerName] = csrf.token
      headers['Idempotency-Key'] = randomUUID()
      if (!(body instanceof FormData)) headers['Content-Type'] = 'application/json'
    }
    headers.Cookie = [...cookies].map(pair => pair.join('=')).join('; ')
    const response = await fetch(new URL(path, base), {
      method, headers, body: body instanceof FormData ? body : JSON.stringify(body),
    })
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0]
      const index = pair.indexOf('=')
      cookies.set(pair.slice(0, index), pair.slice(index + 1))
    }
    return response
  }
  assert.equal((await request('auth/login', 'POST', {loginName, password:env.TEST_PASSWORD})).status, 200)
  return request
}
const admin = await session(env.TEST_ADMIN)
const viewer = await session(env.TEST_VIEWER)
async function json(response, status) {
  assert.equal(response.status, status)
  return response.json()
}
async function create() {
  return json(await admin('admin/articles', 'POST', {title:env.TEST_PREFIX}), 201)
}
const article = await create()
const other = await create()
const root = 'admin/articles/' + article.code
const uploads = root + '/attachments'
function form(size, name = 'example.txt', type = 'text/plain') {
  const body = new FormData()
  body.append('file', new Blob(['x'.repeat(size)], {type}), name)
  return body
}
async function upload(size) {
  const file = await json(await admin(uploads, 'POST', form(size)), 202)
  for (let attempt = 0; attempt < 120; attempt++) {
    const status = await json(await admin(uploads + '/' + file.id), 200)
    if (status.status === 'ready') return status
    assert.equal(status.status, 'pending')
    await delay(250)
  }
  assert.fail('Quá thời gian chờ scan file ' + file.id)
}
const mib = 1024 * 1024
assert.equal((await viewer(uploads, 'POST', form(1))).status, 403)
assert.equal((await admin(uploads, 'POST', form(20*mib + 1))).status, 413)
const doc = {type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Test'}]}]}
function version(a) {
  return {draftId:a.draft.id, draftVersion:a.draft.draftVersion, articleVersion:a.articleVersion}
}
function save(a, refs) {
  return admin('admin/articles/' + a.code + '/draft', 'PUT', {
    ...version(a), title:env.TEST_PREFIX, richTextVersion:1, descriptionDoc:doc,
    resolutionDoc:doc, metadata:a.draft.metadata, attachmentRefs:refs,
  })
}
const ref = (f, position, section = 'description') => ({attachmentId:f.id, position, section})
const files = []
for (let i = 0; i < 5; i++) files.push(await upload(20*mib))
const extra = await upload(1)
const refs = files.map((f,i) => ref(f,i))
const path = 'files/' + files[0].id + '/content'
assert.equal((await viewer(path)).status, 404)
assert.equal((await save(other, [refs[0]])).status, 409)
assert.equal((await save(article, [...refs, ref(extra,5)])).status, 422)
let saved = await json(await save(article, [...refs, ref(files[0],0,'resolution')]), 200)
const publish = a => admin(root + '/publish', 'POST', {...version(a), confirmVerified:true})
await json(await publish(saved), 200)
assert.equal((await viewer(path)).status, 200)
const current = await json(await admin(root), 200)
let next = await json(await admin(root + '/draft/from-current','POST',{articleVersion:current.articleVersion}),200)
const small = [extra]
while (small.length < 21) small.push(await upload(1))
const smallRefs = small.map((f,i) => ref(f,i))
assert.equal((await save(next, smallRefs)).status, 422)
next = await json(await save(next, smallRefs.slice(0,20)), 200)
assert.equal((await viewer(path)).status, 200)
await json(await publish(next), 200)
assert.equal((await viewer(path)).status, 404)
assert.equal((await admin(path)).status, 200)
assert.equal((await admin(uploads + '/' + files[0].id, 'DELETE', {rowVersion:files[0].rowVersion})).status, 409)

const imageData = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2V8AAAAASUVORK5CYII=', 'base64')
async function submitBytes(bytes, name, mime) {
  const body = new FormData()
  body.append('file', new Blob([bytes], {type:mime}), name)
  return admin(uploads, 'POST', body)
}
async function terminal(id) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const state = await json(await admin(uploads + '/' + id), 200)
    if (state.status !== 'pending') return state
    await delay(250)
  }
  assert.fail('Worker chưa hoàn tất ' + id)
}
const fake = await json(await submitBytes(Buffer.from('invalid image'), 'error.png','image/png'), 202)
assert.equal((await terminal(fake.id)).status, 'rejected')
assert.equal((await admin('files/' + fake.id + '/content')).status, 404)
const img = await json(await submitBytes(imageData, 'hinh.png', 'image/png'), 202)
const ready = await terminal(img.id)
assert.equal(ready.status, 'ready')
const thumbnail = 'files/' + img.id + '/thumbnail'
assert.equal((await viewer(thumbnail)).status, 404)
const preview = await admin(thumbnail)
assert.equal(preview.status, 200)
assert.match(preview.headers.get('content-type'), /^image\//)
assert.match(preview.headers.get('cache-control'), /no-store/)
assert.deepEqual(Buffer.from(await (await admin('files/' + img.id + '/content')).arrayBuffer()), imageData)
assert.equal((await admin(uploads + '/' + img.id,'DELETE',{rowVersion:ready.rowVersion})).status,204)
assert.equal((await admin(thumbnail)).status,404)

