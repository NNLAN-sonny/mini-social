import test from 'node:test'
import assert from 'node:assert/strict'
import { detectMime,fileAction } from '../supabase/functions/api/files.ts'
const config={url:'https://project.supabase.co',key:'sb_publishable_test',serviceKey:'server-only'}
test('file validation rejects renamed executables, invalid UTF-8 and fake raster headers',()=>{
 assert.equal(detectMime('x.png',new Uint8Array([77,90,0])),undefined)
 assert.equal(detectMime('x.txt',new Uint8Array([0xff,0xff])),undefined)
 assert.equal(detectMime('x.png',new Uint8Array([137,80,78,71,13,10,26,10])),undefined)
 assert.equal(detectMime('x.txt',new TextEncoder().encode('Nội dung thử nghiệm')),'text/plain')
 assert.equal(detectMime('x.pdf',new TextEncoder().encode('%PDF-1.7\n%%EOF')),'application/pdf')
 assert.equal(detectMime('x.docx',new Uint8Array([80,75,3,4])),undefined)
 assert.equal(detectMime('x.csv',new TextEncoder().encode('a,b')),undefined)
 assert.equal(detectMime('x.log',new TextEncoder().encode('hello')),undefined)
})
test('upload remains quarantined by default and demo readiness is an explicit server option',async()=>{
 for(const mode of [undefined,'demo']){
  const calls=[]
  const body=new FormData();body.append('file',new File(['Nội dung thử'],'test.txt',{type:'application/x-untrusted'}))
  const response=await fileAction(new Request(config.url+'/api/admin/articles/1000/attachments',{method:'POST',headers:{Authorization:'Bearer user'},body}), 'admin/articles/1000/attachments',{...config,fileValidationMode:mode},async(url,init)=>{
   calls.push({url,init})
   if(url.endsWith('/auth/v1/user'))return Response.json({id:'actor'})
   if(url.endsWith('/rpc/mini_social_api'))return Response.json({status:200,body:{role:'Admin',mustChangePassword:false}})
   if(url.includes('/storage/'))return Response.json({})
   const args=JSON.parse(init.body)
   if(args.p_action==='create'){
    assert.equal(args.p_body.mime,'text/plain')
    return Response.json({id:'file',storageKey:'private/random'})
   }
   assert.equal(args.p_body.demoValidation,mode==='demo')
   return Response.json({id:'file',status:mode==='demo'?'ready':'pending',storageKey:'private/random',safeReasonCode:mode==='demo'?'demo_validation_only':'scanner_not_configured'})
  })
  assert.equal(response.status,202)
  const result=await response.json()
  assert.equal(result.status,mode==='demo'?'ready':'pending')
  assert.equal(result.storageKey,undefined)
  assert.equal(calls.filter(c=>c.url.includes('/storage/')).length,1)
 }
})
test('Viewer cannot fetch a file without a current published reference',async()=>{
 let blobCalls=0
 const response=await fileAction(new Request(config.url,{headers:{Authorization:'Bearer viewer'}}),'files/00000000-0000-4000-8000-000000000001/content',config,async url=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'viewer'})
  if(url.endsWith('/rpc/mini_social_api'))return Response.json({status:200,body:{role:'Viewer',mustChangePassword:false}})
  if(url.includes('/storage/')){blobCalls++;return Response.json({})}
  return Response.json({code:'PT404',message:'not_found'},{status:404})
 })
 assert.equal(response.status,404);assert.equal(blobCalls,0)
})
