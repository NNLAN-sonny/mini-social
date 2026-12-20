import test from 'node:test'
import assert from 'node:assert/strict'
import { authAction } from '../supabase/functions/api/auth-actions.ts'
const config={url:'https://project.supabase.co',key:'sb_publishable_test',serviceKey:'server-only'}
const admin={role:'Admin',loginName:'admin@example.invalid'}
test('Viewer cannot reach the Auth admin API',async()=>{
 const result=await authAction(config,async()=>{throw Error('unexpected')},async()=>Response.json({...admin,role:'Viewer'}),'Bearer user','actor','POST','admin/users',{loginName:'new@example.invalid',displayName:'New',role:'Admin'})
 assert.equal(result.status,403)
})
test('an Admin awaiting password change cannot mutate Auth accounts',async()=>{
 const result=await authAction(config,async()=>{throw Error('unexpected')},async()=>Response.json({...admin,mustChangePassword:true}),'Bearer user','actor','POST','admin/users',{loginName:'new@example.invalid',displayName:'New',role:'Admin'})
 assert.equal(result.status,403)
})
test('create generates a temporary password server-side and compensates failed profile writes',async()=>{
 const calls=[]
 const result=await authAction(config,async(url,init)=>{
  calls.push({url,init})
  if(url.endsWith('/auth/v1/admin/users')){
   const body=JSON.parse(init.body)
   assert.ok(body.password.length>=24)
   assert.equal(body.email_confirm,true)
   return Response.json({id:'new-user'})
  }
  if(url.includes('mini_social_auth_commit'))return Response.json({code:'PT409'},{status:409})
  return new Response(null,{status:204})
 },async()=>Response.json(admin),'Bearer user','actor','POST','admin/users',{loginName:'new@example.invalid',displayName:'New',role:'Viewer'})
 assert.equal(result.status,503)
 assert.equal(calls.at(-1).init.method,'DELETE')
 assert.ok(calls.at(-1).url.endsWith('/new-user'))
 assert.ok(!JSON.stringify(await result.json()).includes('server-only'))
})
test('password change requires current password verification before modifying Auth',async()=>{
 const calls=[]
 const result=await authAction(config,async(url)=>{calls.push(url);return Response.json({error:'invalid_credentials'},{status:400})},async()=>Response.json(admin),'Bearer user','actor','POST','auth/change-password',{currentPassword:'wrong',newPassword:'New-Password-123!'})
 assert.equal(result.status,401)
 assert.equal(calls.length,1)
 assert.ok(calls[0].includes('grant_type=password'))
})
