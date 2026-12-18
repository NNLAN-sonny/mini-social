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

const viewer = new Client()
const author = new Client()
const editor = new Client()
const publisher = new Client()
await viewer.login(process.env.TEST_VIEWER)
await author.login(login)
await editor.login(process.env.TEST_EDITOR)
await publisher.login(process.env.TEST_PUBLISHER)
const ids = await Promise.all([author,editor,publisher].map(async c=>(await json(await c.request('auth/me'),200)).id))
assert.equal(new Set(ids).size,3)
const detail = async code=>json(await viewer.request('articles/'+code),200)
const sales = await detail(123)
const inventory = await detail(126)
assert.equal((await viewer.request('catalog')).status,200)
console.log('PASS: seed, sessions, current revisions and catalog available')
assert.equal((await new Client().request('search?q=E101')).status,401,'Search requires a session')

// Pace the suite below the documented per-user search limit.
let lastSearch = 0
async function search(params,status=200) {
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,2100-(Date.now()-lastSearch))))
  lastSearch=Date.now()
  return json(await viewer.request('search?'+new URLSearchParams(params)),status,JSON.stringify(params))
}
const codes = response=>response.results.map(r=>r.code)
const catalog = await json(await viewer.request('catalog'),200)
assert(catalog.publishers.some(p=>p.id===ids[2] && p.displayName))
assert(catalog.publishers.every(p=>!('loginName' in p) && !('passwordHash' in p)))

const hit=await search({q:'  #123  ',productId:inventory.product.id})
assert.equal(hit.mode,'code')
assert.equal(hit.directArticle.code,123)
assert.deepEqual(hit.results,[])
for (const q of ['#124','#2147483647']) {
  const result=await search({q})
  assert.equal(result.codeLookupStatus,'not_found')
  assert.equal(result.directArticle,null)
  assert.deepEqual(result.results,[])
}
assert.equal((await search({q:'#125'})).codeLookupStatus,'archived')
for (const q of ['#abc','#0','#2147483648','   ','x'.repeat(301)]) await search({q},422)
await search({q:'  '+'x'.repeat(300)+'  '})

const doc=text=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]})
const version=a=>({draftId:a.draft.id,draftVersion:a.draft.draftVersion,articleVersion:a.articleVersion})
const root=a=>'admin/articles/'+a.code
async function save(a,title,description,resolution,productId=null) {
  return json(await editor.request(root(a)+'/draft','PUT',{...version(a),title,
    descriptionDoc:doc(description),resolutionDoc:doc(resolution),richTextVersion:1,
    metadata:{...a.draft.metadata,productId},attachmentRefs:[]}),200)
}
async function publish(a){
  return json(await publisher.request(root(a)+'/publish','POST',{...version(a),confirmVerified:true},randomUUID()),200)
}
async function fixture(title,description,resolution,productId){
  const a=await json(await author.request('admin/articles','POST',{title},randomUUID()),201)
  await publish(await save(a,title,description,resolution,productId))
  return a
}
const term='kiểm nghiệm '+tag.slice(-12)
const title=await fixture(term,'Hồ sơ 123','Xác minh')
const description=await fixture('Bài mô tả',term,'Xác minh')
const resolution=await fixture('Bài phương án','Nội dung khác',term)
const ranked=codes(await search({q:term.replace('kiểm nghiệm','KIEM   NGHIEM')}))
assert.deepEqual(ranked.filter(c=>[title.code,description.code,resolution.code].includes(c)),[title.code,description.code,resolution.code])
assert(codes(await search({q:'luu don'})).includes(123))
const number=await search({q:'123'})
assert.equal(number.directArticle.code,123)
assert(codes(number).includes(title.code))
const fuzzy=await fixture('Thanh toán','Xác minh','Tiếp tục')
const exact=await fixture('Thann toán','Xác minh','Tiếp tục')
const typo=codes(await search({q:'thann toán'}))
assert(typo.includes(exact.code) && typo.indexOf(fuzzy.code)>typo.indexOf(exact.code))
const errorCodes=codes(await search({q:'E101'}))
assert(errorCodes.includes(123) && errorCodes.includes(126) && !errorCodes.includes(128))

const scoped=await fixture('Lưu đơn','Biểu mẫu','Xác minh',sales.product.id)
const outside=await fixture('Lưu đơn','Biểu mẫu','Xác minh',inventory.product.id)
const alias=codes(await search({q:'đơn không vô'}))
assert(alias.includes(scoped.code) && !alias.includes(outside.code))
const filters={productId:sales.product.id,moduleId:sales.module.id,tagId:sales.tags[0].id,publishedByUserId:ids[2]}
assert(codes(await search(filters)).includes(123))
assert(!codes(await search({...filters,publishedByUserId:ids[1]})).includes(123))
assert(!codes(await search({productId:sales.product.id})).includes(127))
assert(codes(await search({productId:sales.product.id,includeUnclassified:'true'})).includes(127))
for(const invalid of [{productId:'invalid'},{productId:sales.product.id,moduleId:inventory.module.id},{publishedFrom:'2026-02-30'},{publishedFrom:'2026-01-02',publishedTo:'2026-01-01'}]) await search(invalid,422)

const head=await search({publishedByUserId:ids[2],pageSize:'2'})
const next=await search({publishedByUserId:ids[2],pageSize:'2',cursor:head.nextCursor})
assert(head.nextCursor && next.results.length)
const joined=[...head.results,...next.results]
assert.equal(new Set(joined.map(r=>r.code)).size,joined.length)
assert.deepEqual(joined,joined.toSorted((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)||b.code-a.code))
for(const changed of [{q:'đơn'},{pageSize:'3'},{publishedByUserId:ids[0]}]){
  const problem=await search({publishedByUserId:ids[2],pageSize:'2',cursor:head.nextCursor,...changed},409)
  assert.equal(problem.code,'search_restart_required')
}
const current=await json(await author.request(root(title)),200)
const draft=await json(await author.request(root(title)+'/draft/from-current','POST',{articleVersion:current.articleVersion}),200)
const unique='chuyentrang'+tag.slice(-12)
const edited=await save(draft,unique,'Đã sửa','Xác minh')
assert(!codes(await search({q:unique})).includes(title.code))
const fresh=await publish(edited)
assert(codes(await search({q:unique,publishedByUserId:ids[2]})).includes(title.code))
assert(!codes(await search({q:term})).includes(title.code))
await json(await author.request(root(title)+'/archive','POST',{articleVersion:fresh.articleVersion}),200)
const empty=await search({q:unique})
assert.deepEqual(empty.results,[])
assert.equal(empty.totalCandidates,0)

if (process.env.SEARCH_TEST_LAB) {
  // The test harness creates a dedicated PostgreSQL cluster and discards it after this run.
  const {join,basename} = await import('node:path')
  const {execFileSync} = await import('node:child_process')
  const lab=process.env.SEARCH_TEST_LAB
  assert(/^search13-[a-f0-9]{32}$/.test(basename(lab)))
  assert.equal(new URL(url).port,'5194')
  const pg=process.env.SEARCH_TEST_PG_BIN
  const args=['-X','-At','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','55494','-U','postgres','-d','search13']
  const sql=statement=>execFileSync(join(pg,'psql.exe'),[...args,'-c',statement],{encoding:'utf8'}).trim()
  const moments=['2026-10-14T16:59:59.999Z','2026-10-14T17:00:00Z','2026-10-15T16:59:59.999Z','2026-10-15T17:00:00Z']
  const anchors=[description,resolution,fuzzy,exact]
  for(const [i,a] of anchors.entries()) {
    assert(Number.isSafeInteger(a.code))
    sql("WITH changed AS (UPDATE mini_social.articles SET last_published_at='"+moments[i]+"' WHERE article_code="+a.code+" RETURNING published_revision_id,last_published_at) UPDATE mini_social.article_revisions r SET published_at=c.last_published_at FROM changed c WHERE r.id=c.published_revision_id")
  }
  const day=await search({publishedFrom:'2026-10-15',publishedTo:'2026-10-15',publishedByUserId:ids[2]})
  assert.deepEqual(codes(day).filter(c=>anchors.some(a=>a.code===c)),[fuzzy.code,resolution.code])
  execFileSync(join(pg,'pg_ctl.exe'),['-D',join(lab,'pg'),'-m','fast','stop'])
  await search({q:'luu don'},503)
}
console.log('PASS: local search acceptance cases')
