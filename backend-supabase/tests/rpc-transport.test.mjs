import test from 'node:test'
import assert from 'node:assert/strict'
import {createSupabaseTransport,supportsDirectRpc} from '../../frontend/src/lib/supabase-transport.ts'

const config={url:'https://project.supabase.co',key:'sb_publishable_test',dataTransport:'rpc'}
const user={id:'user-1',loginName:'user@local.invalid',displayName:'User',role:'Viewer',mustChangePassword:false}
const tokens={access_token:'user-jwt',refresh_token:'user-refresh',expires_in:3600}
const envelope=(body,status=200)=>Response.json({status,body})
async function signedIn(handler,options={}) {
  const calls=[]
  const client=createSupabaseTransport({...config,...options},async(url,init)=>{
    calls.push({url,init})
    if(url.includes('grant_type=password'))return Response.json(tokens)
    if(url.endsWith('/rest/v1/rpc/mini_social_api')&&JSON.parse(init.body).p_path==='auth/me')return envelope(user)
    if(url.endsWith('/functions/v1/api/auth/me'))return Response.json(user)
    return handler(url,init)
  })
  assert.equal((await client.postAuth('login',{loginName:user.loginName,password:'fixture'})).status,200)
  calls.length=0
  return {client,calls}
}

test('RPC maps logical GET/filter/cancellation to PostgREST and unwraps the business envelope',async()=>{
  const {client,calls}=await signedIn(async()=>envelope({items:[{code:1000}],total:1}))
  const controller=new AbortController()
  const result=await client.request('articles?page=2&articleType=issue',{signal:controller.signal})
  assert.deepEqual(await result.json(),{items:[{code:1000}],total:1})
  const {url,init}=calls[0]
  assert.equal(url,config.url+'/rest/v1/rpc/mini_social_api')
  assert.equal(init.method,'POST')
  assert.equal(init.headers.get('Authorization'),'Bearer user-jwt')
  assert.equal(init.headers.get('apikey'),config.key)
  assert.equal(init.credentials,'omit')
  assert.deepEqual(JSON.parse(init.body),{p_method:'GET',p_path:'articles',p_query:{page:'2',articleType:'issue'},p_body:null,p_key:null})
  assert.equal(result.headers.get('X-Vacom-Transport'),'rpc')
  controller.abort()
  assert.equal(init.signal.aborted,true)
})

test('write requests preserve body versions/idempotency and 201/204/410 statuses',async()=>{
  const {client,calls}=await signedIn(async(url,init)=>{
    const payload=JSON.parse(init.body)
    if(payload.p_method==='DELETE')return envelope(null,204)
    if(payload.p_method==='GET')return envelope({state:'archived',replacement:null},410)
    return envelope({code:1001},201)
  })
  const body={draftVersion:'v1',articleVersion:'v2'}
  assert.equal((await client.request('admin/articles/1000/publish',{method:'POST',headers:{'Idempotency-Key':'same-key','Content-Type':'application/json'},body:JSON.stringify(body)})).status,201)
  const payload=JSON.parse(calls[0].init.body)
  assert.deepEqual(payload.p_body,body)
  assert.equal(payload.p_key,'same-key')
  const deleted=await client.request('admin/articles/1000/draft',{method:'DELETE',body:JSON.stringify(body)})
  assert.equal(deleted.status,204)
  assert.equal(await deleted.text(),'')
  const archived=await client.request('articles/1000')
  assert.equal(archived.status,410)
  assert.equal((await archived.json()).state,'archived')
})

test('only application routes may use RPC; privileged Auth and file workflows stay Edge',async()=>{
  for(const [route,method] of [['auth/change-password','POST'],['admin/users','POST'],['admin/users/abc/reset-password','POST'],['admin/users/abc/reset-password-check','POST'],['files/abc/content','GET'],['admin/articles/1000/attachments','POST']]) {
    assert.equal(supportsDirectRpc(route,method),false,route)
    const {client,calls}=await signedIn(async()=>Response.json({ok:true}))
    await client.request(route,{method})
    assert.equal(calls[0].url,config.url+'/functions/v1/api/'+route)
  }
  for(const [route,method] of [['auth/me','GET'],['auth/logout','POST'],['admin/users','GET'],['admin/users/abc/disable','POST'],['admin/catalog/article-types/news','PATCH'],['admin/articles/1000/draft/from-revision/abc','POST']])assert.equal(supportsDirectRpc(route,method),true,route)
})

test('edge rollback and rpc-read rollout do not route writes to RPC',async()=>{
  for(const mode of ['edge','rpc-read']) {
    const {client,calls}=await signedIn(async url=>url.includes('/rest/')?envelope({items:[]}):Response.json({items:[]}),{dataTransport:mode})
    await client.request('articles')
    assert.equal(calls[0].url.includes('/rest/'),mode==='rpc-read')
    await client.request('admin/articles/1000/publish',{method:'POST',body:'{}'})
    assert.ok(calls[1].url.includes('/functions/v1/api/'))
  }
  assert.throws(()=>createSupabaseTransport({...config,dataTransport:'anything'}),/Invalid data transport/)
})

test('Edge file upload keeps its multipart body and caller-controlled 120-second cancellation policy',async()=>{
  const {client,calls}=await signedIn(async()=>Response.json({status:'pending'}))
  const controller=new AbortController(),body=new FormData()
  body.append('file',new Blob(['fixture'],{type:'text/plain'}),'fixture.txt')
  await client.request('admin/articles/1000/attachments',{method:'POST',body,signal:controller.signal})
  assert.equal(calls[0].init.signal,controller.signal)
  assert.equal(calls[0].init.body,body)
  assert.equal(calls[0].init.headers.has('Content-Type'),false)
  assert.ok(calls[0].url.includes('/functions/v1/api/'))
})

test('RPC SQLSTATE and JWT failures map to existing errors without leaking internal details',async()=>{
  for(const [httpStatus,error,status,code] of [
    [400,{code:'PT401',message:'session_invalid'},401,'session_invalid'],
    [400,{code:'PT403',message:'access_denied'},403,'access_denied'],
    [400,{code:'PT404',message:'not_found'},404,'not_found'],
    [400,{code:'PT409',message:'concurrency_conflict'},409,'concurrency_conflict'],
    [400,{code:'PT422',message:'invalid_article_type'},422,'invalid_article_type'],
    [400,{code:'PT501',message:'migration_pending'},501,'migration_pending'],
    [401,{code:'PGRST301',message:'private JWT diagnostic'},401,'session_invalid'],
    [403,{code:'42501',message:'private relation name'},403,'access_denied'],
    [500,{code:'42P01',message:'private relation secret'},503,'database_unavailable'],
    [400,{code:'PT409',message:'SQL private detail with spaces'},409,'request_failed'],
  ]) {
    const {client}=await signedIn(async()=>Response.json(error,{status:httpStatus}))
    const response=await client.request('articles')
    assert.equal(response.status,status)
    assert.deepEqual(await response.json(),{status,code,title:code})
  }
})

test('malformed upstream envelopes and non-JSON errors are sanitized; rate limit retains Retry-After',async()=>{
  for(const value of [null,[],{}, {status:200},{status:999,body:{}},{status:'200',body:{}}]){
    const {client}=await signedIn(async()=>Response.json(value))
    const response=await client.request('articles')
    assert.equal(response.status,503)
  }
  const {client}=await signedIn(async()=>new Response('private proxy page',{status:429,headers:{'Retry-After':'5'}}))
  const response=await client.request('articles')
  assert.equal(response.status,429)
  assert.equal(response.headers.get('Retry-After'),'5')
  assert.equal((await response.json()).code,'rate_limited')
})

test('invalid JSON and duplicate query parameters fail locally without RPC calls',async()=>{
  const {client,calls}=await signedIn(async()=>{throw Error('Should not fetch')})
  assert.equal((await client.request('articles?page=1&page=2')).status,422)
  assert.equal((await client.request('admin/articles',{method:'POST',body:'{'})).status,400)
  assert.equal((await client.request('admin/articles',{method:'POST',body:'[]'})).status,400)
  assert.equal((await client.request('admin/articles',{method:'POST',body:new FormData()})).status,415)
  assert.equal(calls.length,0)
})

test('network failure after a write never falls back or retries through Edge',async()=>{
  const {client,calls}=await signedIn(async()=>{throw new TypeError('Failed to fetch')})
  await assert.rejects(client.request('admin/articles/1000/publish',{method:'POST',body:'{}'}),/Failed to fetch/)
  assert.equal(calls.length,1)
  assert.ok(calls[0].url.includes('/rest/v1/rpc/'))
})

test('aborted callers do not reach the network; timeout cancels an active RPC',async()=>{
  const {client,calls}=await signedIn(async(url,init)=>new Promise((resolve,reject)=>{
    init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true})
  }),{timeoutMs:30})
  const aborted=new AbortController();aborted.abort()
  await assert.rejects(client.request('articles',{signal:aborted.signal}),{name:'AbortError'})
  assert.equal(calls.length,0)
  // Keep the process alive while AbortSignal.timeout's unref'ed timer runs.
  const timer=setTimeout(()=>{},100)
  try {await assert.rejects(client.request('articles'),{name:'TimeoutError'})}finally{clearTimeout(timer)}
  assert.equal(calls.length,1)
})

test('RPC callers share refresh; canceling one caller does not cancel the other or send its request',async t=>{
  let now=1000,release,started
  t.mock.method(Date,'now',()=>now)
  const refreshStarted=new Promise(resolve=>{started=resolve})
  const refreshResult=new Promise(resolve=>{release=resolve})
  let refreshes=0,dataCalls=0
  const client=createSupabaseTransport(config,async(url,init)=>{
    if(url.includes('grant_type=password'))return Response.json(tokens)
    if(url.includes('grant_type=refresh_token')){refreshes++;started();await refreshResult;return Response.json({...tokens,access_token:'fresh-jwt'})}
    const payload=JSON.parse(init.body)
    if(payload.p_path==='auth/me')return envelope(user)
    dataCalls++
    assert.equal(init.headers.get('Authorization'),'Bearer fresh-jwt')
    return envelope({items:[]})
  })
  await client.postAuth('login',{loginName:user.loginName,password:'fixture'})
  now+=3600_000
  const controller=new AbortController()
  const canceled=client.request('articles',{signal:controller.signal})
  const kept=client.request('catalog')
  await refreshStarted
  controller.abort()
  await assert.rejects(canceled,{name:'AbortError'})
  release()
  assert.equal((await kept).status,200)
  assert.equal(refreshes,1)
  assert.equal(dataCalls,1)
})

test('question links use direct RPC only for supported methods, with version and IDs intact',async()=>{
  const {client,calls}=await signedIn(async()=>envelope({items:[],version:'v2'}))
  const payload={questionIds:['q1','q2'],version:'v1'}
  const admin='admin/articles/1000/questions'
  for(const [path,method] of [['articles/1000/questions','GET'],[admin,'GET'],[admin,'PUT']]){
    const result=await client.request(path,{method,body:method==='PUT'?JSON.stringify(payload):undefined})
    assert.equal(result.status,200)
    const {url,init}=calls.at(-1)
    assert.equal(url,config.url+'/rest/v1/rpc/mini_social_api')
    const args=JSON.parse(init.body)
    assert.equal(args.p_path,path)
    assert.equal(args.p_method,method)
    assert.deepEqual(args.p_body,method==='PUT'?payload:null)
  }
  assert.equal(calls.length,3)
  assert.equal(supportsDirectRpc(admin,'DELETE'),false)
  assert.equal(supportsDirectRpc('articles/1000/questions','PUT'),false)
  assert.equal(supportsDirectRpc('questions/uploads','POST'),false)
})
