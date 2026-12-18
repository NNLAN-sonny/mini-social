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

const root = 'admin/articles'
const doc = text => ({type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]})
const version = article => ({draftId:article.draft.id,draftVersion:article.draft.draftVersion,articleVersion:article.articleVersion})
const create = suffix => writer.request(root,'POST',{title:tag+' '+suffix},randomUUID()).then(r=>json(r,201))
const save = (article, title) => editor.request(root+'/'+article.code+'/draft','PUT',{
  ...version(article),title,richTextVersion:1,descriptionDoc:doc(title),resolutionDoc:doc('Kiểm tra rồi lưu lại.'),
  metadata:article.draft.metadata,attachmentRefs:[],
}).then(r=>json(r,200))

const articlePath = code => root+'/'+code
const get = code => writer.request(articlePath(code)).then(r=>json(r,200))
const action = (client,code,name,articleVersion,key) =>
  client.request(articlePath(code)+'/'+name,'POST',{articleVersion},key)
const pinned = query => reader.request('articles?pinnedOnly=true&'+query).then(r=>json(r,200))
const publish = (article,restore=false) => writer.request(articlePath(article.code)+'/publish','POST',{
  ...version(article),confirmVerified:true,confirmRestore:restore
},randomUUID()).then(r=>json(r,200))

// The fresh local seed contains five pinned articles. Verify both public entry points.
const first = await pinned('page=1&pageSize=3')
const second = await pinned('page=2&pageSize=3')
assert.equal(first.total,5)
assert.equal(first.items.length,3)
assert.equal(second.items.length,2)
const cards=[...first.items,...second.items]
assert.deepEqual(cards.map(x=>x.code).sort((a,b)=>a-b),[123,126,127,128,129])
assert.deepEqual(cards.map(x=>x.code),cards.toSorted((a,b)=>Date.parse(b.pinnedAt)-Date.parse(a.pinnedAt)||b.code-a.code).map(x=>x.code))
for(const card of cards){
  const detail=await json(await reader.request('articles/'+card.code),200)
  assert.equal(card.title,detail.title)
  assert.equal(card.pinnedAt,detail.pinnedAt)
}
console.log('PASS: five seed cards, top three, pagination and public detail')

const draft=await create('ghim')
const code=draft.code
const path=articlePath(code)
assert.equal((await action(writer,code,'pin',draft.articleVersion,randomUUID())).status,422,'Admin pin draft')
const saved=await save(draft,tag+' v1')
const published=await publish(saved)
const before=await get(code)
for(const name of ['pin','unpin']){
  assert.equal((await action(reader,code,name,before.articleVersion,randomUUID())).status,403)
}
const keys=[randomUUID(),randomUUID()]
const responses=await Promise.all([writer,other].map((c,i)=>action(c,code,'pin',before.articleVersion,keys[i])))
assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
const winner=responses.findIndex(r=>r.status===200)
const pin=await responses[winner].json()
assert.equal(pin.code,code)
assert(Number.isFinite(Date.parse(pin.pinnedAt)))
assert.notEqual(pin.articleVersion,before.articleVersion)
assert.deepEqual(await json(await action(writer,code,'pin',pin.articleVersion,randomUUID()),200),pin)
const winningClient=[writer,other][winner]
assert.deepEqual(await json(await action(winningClient,code,'pin',before.articleVersion,keys[winner]),200),pin)
assert.equal((await action(winningClient,code,'pin',pin.articleVersion,keys[winner])).status,409)
assert.equal((await action(writer,code,'unpin',before.articleVersion)).status,409)
const listing=await json(await writer.request(root+'?pinnedOnly=true&pageSize=50'),200)
assert(listing.items.every(x=>x.pinnedAt && x.articleVersion))
assert.equal(listing.items.find(x=>x.code===code)?.articleVersion,pin.articleVersion)
const top=async()=> (await pinned('pageSize=3')).items[0]
assert.equal((await top()).code,code)
const v2=await json(await writer.request(path+'/draft/from-current','POST',{articleVersion:pin.articleVersion}),200)
const edited=await save(v2,tag+' v2')
assert.equal((await top()).title,saved.draft.title)
await publish(edited)
const current=await top()
assert.equal(current.title,edited.draft.title)
assert.equal(current.descriptionSnippet,edited.draft.title)
assert.equal(current.pinnedAt,pin.pinnedAt)
const unpinned=await json(await action(writer,code,'unpin',(await get(code)).articleVersion),200)
assert.equal(unpinned.pinnedAt,null)
assert.deepEqual(await json(await action(writer,code,'unpin',unpinned.articleVersion),200),unpinned)
assert(!(await pinned('pageSize=50')).items.some(x=>x.code===code))
assert.equal((await json(await reader.request('articles/by-code/'+code),200)).code,code)
const again=await json(await action(writer,code,'pin',unpinned.articleVersion,randomUUID()),200)
assert(Date.parse(again.pinnedAt)>Date.parse(pin.pinnedAt))
await json(await writer.request(path+'/archive','POST',{articleVersion:again.articleVersion}),200)
assert(!(await pinned('pageSize=50')).items.some(x=>x.code===code))
const archived=await get(code)
assert.equal((await action(writer,code,'pin',archived.articleVersion,randomUUID())).status,422)
const restore=await json(await writer.request(path+'/draft/from-revision/'+published.publishedRevisionId,'POST',{articleVersion:archived.articleVersion}),200)
await publish(restore,true)
assert.equal((await json(await reader.request('articles/'+code),200)).pinnedAt,null)
assert(!(await pinned('pageSize=50')).items.some(x=>x.code===code))
console.log('PASS: lifecycle, current revision, roles, optimistic concurrency and replay')
