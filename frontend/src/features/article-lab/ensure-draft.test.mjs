import test from 'node:test'
import assert from 'node:assert/strict'
import { createDraftGate } from './ensure-draft.ts'

test('opening an editor reserves an ID without any server call', async()=>{
  let calls=0
  const gate=createDraftGate('reserved-id',async()=>{calls++;return {code:1000}})
  await Promise.resolve()
  assert.equal(gate.state,'idle')
  assert.equal(gate.id,'reserved-id')
  assert.equal(calls,0)
})
test('typing and file selection share a single creation; uploads wait for its result',async()=>{
  let finish
  let calls=0
  const events=[]
  const gate=createDraftGate('same-id',id=>{
    calls++;events.push(`create:${id}`)
    return new Promise(resolve=>{finish=resolve})
  })
  const typing=gate.ensure()
  const choosing=gate.ensure()
  assert.equal(typing,choosing)
  const upload=choosing.then(article=>events.push(`upload:${article.code}`))
  await Promise.resolve()
  assert.deepEqual(events,['create:same-id'])
  finish({code:1001})
  await upload
  assert.deepEqual(events,['create:same-id','upload:1001'])
  assert.deepEqual(await gate.ensure(),{code:1001})
  assert.equal(calls,1)
})
test('retry after a lost response uses the same UUID; failure does not automatically loop',async()=>{
  const ids=[]
  const gate=createDraftGate('stable-id',async id=>{
    ids.push(id)
    if(ids.length===1)throw new Error('Lost response')
    return {code:1002}
  })
  await assert.rejects(gate.ensure(),/Lost response/)
  assert.equal(gate.state,'error')
  await Promise.resolve()
  assert.deepEqual(ids,['stable-id'])
  assert.deepEqual(await gate.ensure(),{code:1002})
  assert.deepEqual(ids,['stable-id','stable-id'])
})
