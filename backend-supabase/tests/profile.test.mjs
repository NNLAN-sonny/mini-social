import test from 'node:test'
import assert from 'node:assert/strict'
import {createSupabaseTransport,supportsDirectRpc} from '../../frontend/src/lib/supabase-transport.ts'
import {createHandler} from '../supabase/functions/api/core.ts'
const config={url:'https://profile-test.supabase.co',key:'sb_publishable_fixture'}
const user={id:'viewer-a',displayName:'Trùng tên',role:'Viewer',loginName:'a@test.invalid',mustChangePassword:false}
for(const mode of ['rpc','rpc-read','edge'])test(`profile and scoped lists preserve contract over ${mode}`,async()=>{
 const calls=[]
 const client=createSupabaseTransport({...config,dataTransport:mode},async(url,init)=>{
  if(url.includes('grant_type=password'))return Response.json({access_token:'fixture',refresh_token:'fixture',expires_in:3600})
  const rpc=url.includes('/rpc/')
  const args=rpc?JSON.parse(init.body):null
  if(args?.p_path==='auth/me'||url.endsWith('/auth/me'))return Response.json(rpc?{status:200,body:user}:user)
  calls.push({url,init,args})
  return Response.json(rpc?{status:200,body:user}:user)
 })
 await client.postAuth('login',{loginName:user.loginName,password:'fixture'})
 const body={displayName:'Tên mới',rowVersion:'v1'}
 await client.request('me/profile')
 await client.request('me/profile',{method:'PATCH',body:JSON.stringify(body)})
 await client.request('questions?scope=mine&keyword=hoa+don&page=2&status=unanswered')
 await client.request('admin/articles?scope=mine&state=published&unpinnedOnly=true&page=2')
 assert.equal(calls[0].url.includes('/rpc/'),mode!=='edge')
 assert.equal(calls[1].url.includes('/rpc/'),mode==='rpc')
 if(mode==='rpc')assert.deepEqual(calls[1].args.p_body,body)
 if(mode!=='edge'){
  assert.equal(calls[2].args.p_query.scope,'mine');assert.equal(calls[2].args.p_query.page,'2')
  assert.equal(calls[3].args.p_query.unpinnedOnly,'true')
 }
 assert.equal(supportsDirectRpc('me/profile','DELETE'),false)
})
for(const [code,status] of [['PT401',401],['PT403',403],['PT405',405],['PT409',409],['PT422',422]])test(`gateway maps profile ${code} without changing request ownership`,async()=>{
 let seen
 const handler=createHandler({...config,origins:['http://localhost:5173']},{fetch:async(url,init)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:user.id})
  seen=JSON.parse(init.body)
  return Response.json({code,message:'profile_error'},{status:400})
 }})
 const response=await handler(new Request(config.url+'/functions/v1/api/me/profile',{method:'PATCH',headers:{Origin:'http://localhost:5173',Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify({displayName:'Tên mới',rowVersion:'v1'})}))
 assert.equal(response.status,status)
 assert.equal(seen.p_path,'me/profile');assert.equal(seen.p_method,'PATCH')
 assert.deepEqual(seen.p_body,{displayName:'Tên mới',rowVersion:'v1'})
 assert.equal(seen.p_actor,undefined)
})
