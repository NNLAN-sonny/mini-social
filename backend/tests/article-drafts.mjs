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

const admin = new Client()
await admin.login(login)
const path = 'admin/articles'
const initial = await admin.request(path+'?q='+tag)
assert.equal(initial.status,200,'admin draft API available')
assert.equal((await initial.json()).total,0)
if (process.env.TEST_VIEWER) {
  const viewer = new Client()
  await viewer.login(process.env.TEST_VIEWER)
  assert.equal((await viewer.request(path)).status,403)
  assert.equal((await viewer.request(path,'POST',{title:tag},randomUUID())).status,403)
}
const key=randomUUID()
const title=tag+' Định dạng tiếng Việt'
const [one,two,parallelReplay] = await Promise.all([
  admin.request(path,'POST',{title},key),
  admin.request(path,'POST',{title:tag+' khác'},randomUUID()),
  admin.request(path,'POST',{title},key)
])
assert.equal(one.status,201)
assert.equal(two.status,201)
const created=await one.json(), another=await two.json()
assert.notEqual(created.code,another.code)
assert.equal(parallelReplay.status,201)
assert.deepEqual(await parallelReplay.json(),created)
const articlePath = path+'/'+created.code
const desc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Mô tả lỗi có dấu',marks:[{type:'bold'}]}]}]}
const resolution={type:'doc',content:[{type:'orderedList',attrs:{start:1,type:null},content:[{type:'listItem',content:[{type:'paragraph',content:[{type:'text',text:'Mở hướng dẫn',marks:[{type:'link',attrs:{href:'https://example.com/help',target:'_blank',rel:'noopener noreferrer',class:null,title:null}}]}]}]}]}]}
const versions = article => ({ draftId:article.draft.id, draftVersion:article.draft.draftVersion, articleVersion:article.articleVersion })
const payload={...versions(created),title,richTextVersion:1,descriptionDoc:desc,resolutionDoc:resolution,metadata:created.draft.metadata,attachmentRefs:[]}
assert.equal((await admin.request(articlePath+'/draft','PUT',{...payload,richTextVersion:2})).status,422)
const invalid={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Liên kết',marks:[{type:'link',attrs:{href:'javascript:void(0)'}}]}]}]}
assert.equal((await admin.request(articlePath+'/draft','PUT',{...payload,resolutionDoc:invalid})).status,422)
const [first,second] = await Promise.all([
  admin.request(articlePath+'/draft','PUT',payload),
  admin.request(articlePath+'/draft','PUT',payload)
])
assert.deepEqual([first.status,second.status].sort(),[200,409])
const read=await (await admin.request(articlePath)).json()
assert.deepEqual(read.draft.descriptionDoc,desc)
assert.deepEqual(read.draft.resolutionDoc,resolution)
assert.deepEqual(await (await admin.request(path,'POST',{title},key)).json(),created)
assert.equal((await admin.request(path,'POST',{title:title+' sửa'},key)).status,409)
assert.equal((await admin.request(articlePath+'/draft','DELETE',versions(read))).status,204)
const discarded = await (await admin.request(articlePath)).json()
assert.equal(discarded.draft,null)
const restarted = await admin.request(articlePath+'/draft/from-current','POST',{articleVersion:discarded.articleVersion})
assert.equal(restarted.status,200)
const empty = await restarted.json()
assert.equal(empty.code,created.code)
assert.notEqual(empty.draft.id,created.draft.id)
const later=await (await admin.request(path,'POST',{title:tag+' sau hủy'},randomUUID())).json()
assert(later.code>created.code)
console.log('API passed: permissions, PA2, replay, schema and URL checks, JSON round trip, stale version and discard.')
