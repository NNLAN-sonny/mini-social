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

const catalog = 'admin/catalog/'
const createItem = (kind, body) => writer.request(catalog+kind,'POST',body).then(r=>json(r,201))
const product = await createItem('products',{name:tag})
const other = await createItem('products',{name:tag+' B'})
const module = await createItem('modules',{name:tag,productId:product.id})
const label = await createItem('tags',{name:tag})
assert.equal((await reader.request(catalog+'tags','POST',{name:tag})).status,403)
const aliases = 'admin/search-aliases'
const alias = await json(await writer.request(aliases,'POST',{
  sourcePhrase:tag,expansionPhrase:'kiểm tra phiếu',productId:product.id
}),201)
assert((await json(await writer.request(aliases+'?productId='+product.id),200)).items.some(x=>x.id===alias.id))
const create = () => writer.request('admin/articles','POST',{title:tag},randomUUID()).then(r=>json(r,201))
const version = a => ({draftId:a.draft.id,draftVersion:a.draft.draftVersion,articleVersion:a.articleVersion})
const doc = {type:'doc',content:[{type:'paragraph',content:[{type:'text',text:tag}]}]}
const save = (a,metadata) => writer.request('admin/articles/'+a.code+'/draft','PUT',{
  ...version(a),title:tag,descriptionDoc:doc,resolutionDoc:doc,richTextVersion:1,attachmentRefs:[],metadata
})
const metadata = {productId:product.id,moduleId:module.id,tagIds:[label.id],appliedVersions:null,
  errorCodes:['E42'],alternativePhrases:['kẹt phiếu']}
let a = await create()
assert.equal((await save(a,{...metadata,productId:other.id})).status,422)
a = await json(await save(a,metadata),200)
assert.deepEqual(a.draft.metadata,metadata)
const second = await json(await save(await create(),{...metadata,productId:other.id,moduleId:null}),200)
assert.deepEqual(second.draft.metadata.errorCodes,a.draft.metadata.errorCodes)
const path = 'admin/articles/'+a.code
await json(await writer.request(path+'/publish','POST',{...version(a),confirmVerified:true},randomUUID()),200)
const changed = await json(await writer.request(catalog+'tags/'+label.id,'PATCH',{
  name:tag+' mới',isActive:false,rowVersion:label.rowVersion
}),200)
assert.equal((await writer.request(catalog+'tags/'+label.id,'PATCH',{
  name:tag,isActive:true,rowVersion:label.rowVersion
})).status,409)
const publicArticle = () => reader.request('articles/'+a.code).then(r=>json(r,200))
assert.equal((await publicArticle()).tags[0].name,changed.name)
a = await json(await writer.request(path),200)
a = await json(await writer.request(path+'/draft/from-current','POST',{articleVersion:a.articleVersion}),200)
a = await json(await save(a,metadata),200)
a = await json(await save(a,{...metadata,productId:other.id,moduleId:null,tagIds:[]}),200)
assert.equal((await publicArticle()).product.id,product.id)
assert.equal((await save(a,metadata)).status,422)
console.log('OK catalog, aliases, revision metadata, publication isolation and inactive references')
