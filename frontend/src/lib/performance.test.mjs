import test from 'node:test'
import assert from 'node:assert/strict'
import {measureApi,performanceDiagnostics} from './performance.ts'

test('browser samples include upstream durations, omit search text and preserve response consumption',async()=>{
  performanceDiagnostics.clear()
  const response=await measureApi('articles?q=private-search',undefined,async()=>Response.json({items:[{title:'private-title'}]},
    {headers:{'Server-Timing':'auth;dur=12.5, rpc;dur=30, edge;dur=45'}}))
  assert.equal((await response.json()).items[0].title,'private-title')
  await new Promise(resolve=>setTimeout(resolve,10))
  const [sample]=performanceDiagnostics.samples()
  assert.equal(sample.authMs,12.5)
  assert.equal(sample.rpcMs,30)
  assert.equal(sample.route,'articles')
  assert.ok(sample.totalMs>=0)
  assert.doesNotMatch(JSON.stringify(sample),/private-search|private-title/)
})

test('network failures are measured and rethrown; files are not buffered for measurements',async()=>{
  performanceDiagnostics.clear()
  const failure=new Error('network failed')
  await assert.rejects(measureApi('articles',undefined,async()=>{throw failure}),error=>error===failure)
  assert.equal(performanceDiagnostics.samples()[0].status,0)
  const file=new Response('file')
  assert.equal(await measureApi('files/abc/content',undefined,async()=>file),file)
  assert.equal(performanceDiagnostics.samples().length,1)
})
