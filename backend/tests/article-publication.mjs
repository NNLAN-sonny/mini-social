import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const url = process.env.TEST_API
const login = process.env.TEST_ADMIN
const secret = process.env.TEST_PASSWORD
const tag = process.env.TEST_PREFIX
assert(url && /^draft-check-[a-f0-9]{32}$/.test(tag ?? '') && login?.endsWith('@seed.example.invalid') && secret)
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname))

class Client {
  cookies = new Map()
  async request(path, method = 'GET', body, key) {
    const headers = { Accept: 'application/json' }
    if (method !== 'GET') {
      const token = await (await this.request('auth/csrf')).json()
      headers[token.headerName] = token.token
      headers['Content-Type'] = 'application/json'
    }
    if (key) headers['Idempotency-Key'] = key
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([name,value]) => name+'='+value).join('; ')
    const response = await fetch(url+'/api/v1/'+path, {method,headers,body:body === undefined ? undefined : JSON.stringify(body)})
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';',1)[0]
      const delimiter = pair.indexOf('=')
      this.cookies.set(pair.slice(0,delimiter),pair.slice(delimiter+1))
    }
    return response
  }
  async login(loginName) {
    assert.equal((await this.request('auth/login','POST',{loginName,password:secret})).status,200)
  }
}


async function json(response, status, label) {
  assert.equal(response.status, status, label)
  return response.json()
}

const writer = new Client()
const reader = new Client()
await writer.login(login)
await reader.login(process.env.TEST_VIEWER)
const editor = process.env.TEST_EDITOR ? new Client() : writer
if (process.env.TEST_EDITOR) await editor.login(process.env.TEST_EDITOR)
const other = process.env.TEST_PUBLISHER ? new Client() : writer
if (process.env.TEST_PUBLISHER) await other.login(process.env.TEST_PUBLISHER)
const publisher = await json(await other.request('auth/me'),200)
const root = 'admin/articles'
const doc = text => ({type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]})
const version = article => ({draftId:article.draft.id,draftVersion:article.draft.draftVersion,articleVersion:article.articleVersion})
const create = suffix => writer.request(root,'POST',{title:tag+' '+suffix},randomUUID()).then(r=>json(r,201))
const save = (article, title) => editor.request(root+'/'+article.code+'/draft','PUT',{
  ...version(article),title,richTextVersion:1,descriptionDoc:doc(title),resolutionDoc:doc('Kiểm tra rồi lưu lại.'),
  metadata:article.draft.metadata,attachmentRefs:[],
}).then(r=>json(r,200))

let child = await create('phiên bản một')
child = await save(child,tag+' phiên bản một')
const adminPath = root+'/'+child.code
const publicPath = 'articles/'+child.code
const body = {...version(child),confirmVerified:true}
const key = randomUUID()
const first = await json(await other.request(adminPath+'/publish','POST',body,key),200,'API publish phải tồn tại')
assert.equal(first.code,child.code)
if (process.env.TEST_EDITOR && process.env.TEST_PUBLISHER) {
  const editorProfile = await json(await editor.request('auth/me'),200)
  const writerProfile = await json(await writer.request('auth/me'),200)
  assert.equal(new Set([publisher.id,editorProfile.id,writerProfile.id]).size,3)
  assert.equal(child.createdByDisplayName,writerProfile.displayName)
  assert.equal(child.draft.updatedByDisplayName,editorProfile.displayName)
}
assert.deepEqual(await json(await other.request(adminPath+'/publish','POST',body,key),200),first)
assert.equal((await other.request(adminPath+'/publish','POST',body,randomUUID())).status,409)
assert.equal((await json(await reader.request(publicPath),200)).publishedByDisplayName,publisher.displayName)
const cards = await json(await reader.request('articles'),200)
assert(cards.items.some(item=>item.code===child.code && item.publishedByDisplayName===publisher.displayName))
assert.equal((await reader.request(adminPath+'/revisions')).status,403)
const never = await create('chưa công khai')
assert.equal((await reader.request('articles/'+never.code)).status,404)

const published = await json(await writer.request(adminPath),200)
let next = await json(await writer.request(adminPath+'/draft/from-current','POST',{articleVersion:published.articleVersion}),200)
next = await save(next,tag+' phiên bản hai')
assert.equal((await json(await reader.request(publicPath),200)).title,tag+' phiên bản một')
const nextBody = {...version(next),confirmVerified:true}
const concurrent = await Promise.all([randomUUID(),randomUUID()].map(k=>other.request(adminPath+'/publish','POST',nextBody,k)))
assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409])
const history = await json(await writer.request(adminPath+'/revisions?revisionNumber=1&pageSize=1'),200)
assert.equal(history.items.length,1)
assert.equal(history.items[0].revisionId,first.publishedRevisionId)
assert.equal(history.items[0].publishedByDisplayName,publisher.displayName)
const snapshot = await json(await writer.request(adminPath+'/revisions/'+first.publishedRevisionId),200)
assert.equal(snapshot.title,tag+' phiên bản một')
const current = await json(await writer.request(adminPath),200)
const restored = await json(await writer.request(adminPath+'/draft/from-revision/'+first.publishedRevisionId,'POST',{articleVersion:current.articleVersion}),200)
assert.equal(restored.code,child.code)
assert.equal(restored.draft.title,snapshot.title)
assert.equal((await json(await reader.request(publicPath),200)).title,tag+' phiên bản hai')
await json(await writer.request(adminPath+'/archive','POST',{articleVersion:restored.articleVersion,replacementCode:123}),200)
const archived = await json(await reader.request(publicPath),410)
assert.equal(archived.replacement.code,123)
assert(!Object.hasOwn(archived,'descriptionDoc'))
console.log('Passed: publish, replay and concurrent writes, author attribution, public boundary, history, restore and archive.')
