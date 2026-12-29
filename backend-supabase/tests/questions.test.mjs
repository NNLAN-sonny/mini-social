import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandler } from '../supabase/functions/api/core.ts'

const origin = 'https://example.github.io'
const config = { url:'https://project.supabase.co', key:'client', serviceKey:'server', origins:[origin] }
const id = 'f7000000-0000-4000-8000-000000000001'

test('Viewer uploads, checks and removes an unattached question file via the private gateway', async () => {
  const actions = []
  const handler = createHandler(config, { fetch: async (url, init) => {
    if (url.endsWith('/auth/v1/user')) return Response.json({id:'viewer'})
    if (url.endsWith('/rpc/mini_social_api')) return Response.json({status:200,body:{role:'Viewer',mustChangePassword:false}})
    if (url.includes('/storage/')) return Response.json({})
    const {p_actor,p_action,p_body} = JSON.parse(init.body)
    assert.equal(p_actor,'viewer')
    assert.equal(p_body.question,true)
    assert.equal('code' in p_body,false)
    actions.push(p_action)
    return Response.json({id,status:'pending',rowVersion:'1',storageKey:'questions/private'})
  }})
  const send = (path,method,body) => handler(new Request(config.url+'/functions/v1/api/'+path,
    {method,body,headers:{Origin:origin,Authorization:'Bearer viewer'}}))
  const form = new FormData()
  form.append('file',new File(['Nội dung'],'question.txt'))
  const upload = await send('questions/uploads','POST',form)
  assert.equal(upload.status,202)
  assert.equal((await upload.json()).storageKey,undefined)
  const path = 'questions/uploads/'+id
  const status = await send(path,'GET')
  assert.equal(status.status,200)
  assert.equal((await status.json()).storageKey,undefined)
  assert.equal((await send(path,'DELETE',JSON.stringify({rowVersion:'1'}))).status,204)
  assert.equal((await send('admin/articles/1000/attachments','POST',form)).status,403)
  assert.deepEqual(actions,['question_create','uploaded','status','delete','deleted'])
})
