import test from 'node:test'
import assert from 'node:assert/strict'
import {abortable,createSessionCheckGate,shouldClearSessionCache} from './session-check.ts'

const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done});return {promise,resolve}}

test('login freshness skips URL/focus checks, expires at 30 seconds and forced checks bypass it',async()=>{
  let now=1000,calls=0
  const gate=createSessionCheckGate(30000,()=>now)
  const read=async()=>{calls++;gate.verified()}
  await gate.run(false,read)
  assert.equal(calls,1,'startup must verify')
  await gate.run(false,read)
  now+=29999
  await gate.run(false,read)
  assert.equal(calls,1)
  now++
  await gate.run(false,read)
  assert.equal(calls,2)
  await gate.run(true,read)
  assert.equal(calls,3)
})

test('concurrent checks share exactly one request even if a force trigger arrives',async()=>{
  const gate=createSessionCheckGate(),waiting=deferred()
  let calls=0
  const read=async()=>{calls++;await waiting.promise}
  const first=gate.run(false,read)
  const second=gate.run(true,read)
  assert.equal(first,second)
  await Promise.resolve()
  assert.equal(calls,1)
  waiting.resolve()
  await Promise.all([first,second])
})

test('logout invalidation aborts an old check and its cleanup cannot clear a newer request',async()=>{
  const gate=createSessionCheckGate(),old=deferred(),next=deferred()
  let signal,calls=0
  const first=gate.run(false,async s=>{signal=s;await old.promise})
  await Promise.resolve()
  gate.invalidate()
  assert.equal(signal.aborted,true)
  const second=gate.run(true,async()=>{calls++;await next.promise})
  old.resolve()
  await first
  assert.equal(gate.run(true,async()=>{throw Error('must join second request')}),second)
  next.resolve()
  await second
  assert.equal(calls,1)
})

test('network errors leave checks retryable and aborted waits do not wait for token refresh',async()=>{
  const gate=createSessionCheckGate()
  await assert.rejects(gate.run(false,async()=>{throw Error('offline')}),/offline/)
  let retried=false
  await gate.run(false,async()=>{retried=true})
  assert.equal(retried,true)
  const waiting=deferred(),controller=new AbortController()
  const bounded=abortable(waiting.promise,controller.signal)
  controller.abort(new DOMException('Timed out','TimeoutError'))
  await assert.rejects(bounded,{name:'TimeoutError'})
  waiting.resolve('late refresh')
})

test('transient offline/loading preserve cache; logout, identity and permission changes clear it',()=>{
  const ready={mode:'interface',remoteStatus:'ready',remoteUser:{id:'u1',role:'Admin',mustChangePassword:false}}
  for(const status of ['offline','loading','ready'])assert.equal(shouldClearSessionCache({...ready,remoteStatus:status},ready),false)
  assert.equal(shouldClearSessionCache(ready,{...ready,remoteStatus:'offline'}),false)
  assert.equal(shouldClearSessionCache({...ready,remoteStatus:'signed-out',remoteUser:undefined},ready),true)
  assert.equal(shouldClearSessionCache({...ready,remoteUser:{...ready.remoteUser,id:'u2'}},ready),true)
  assert.equal(shouldClearSessionCache({...ready,remoteUser:{...ready.remoteUser,role:'Viewer'}},ready),true)
  assert.equal(shouldClearSessionCache({...ready,remoteStatus:'change-password',remoteUser:{...ready.remoteUser,mustChangePassword:true}},ready),true)
})
