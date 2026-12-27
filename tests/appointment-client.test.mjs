import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchEditState, submitStatus } from '../lib/foundation/appointment-client.ts'
const target={tenantId:'tenant-a',branchId:'branch-a',objectId:'apt-01'}
const cmd={expectedRevision:0,status:'confirmed',idempotencyKey:'unique-intent-01'}
test('strict edit-state transport and response validation',async()=>{
 const state=await fetchEditState(target,undefined,async(url,init)=>{
  assert.equal(url,'/api/patient-book/appointment-status?tenant=tenant-a&branch=branch-a&id=apt-01');assert.equal(init.method,'GET');assert.equal(init.cache,'no-store');assert.equal(init.credentials,'same-origin');assert.equal(init.redirect,'error');return Response.json({state:{status:'scheduled',revision:0}})
 });assert.equal(state.revision,0)
 await assert.rejects(()=>fetchEditState(target,undefined,async()=>Response.json({state:{status:'scheduled',revision:0,patient:'private'}})),{code:'invalid-response'})
})
test('ambiguous response retries exact same intent; denial never retries',async()=>{
 const calls=[];const result=await submitStatus(target,cmd,undefined,async(url,init)=>{calls.push(init.body);assert.equal(init.method,'POST');return calls.length===1?new Response('',{status:503}):Response.json({result:{status:'confirmed',revision:1,replayed:true}})})
 assert.deepEqual(calls,[JSON.stringify(cmd),JSON.stringify(cmd)]);assert.equal(result.replayed,true)
 let n=0;await assert.rejects(()=>submitStatus(target,cmd,undefined,async()=>{n++;return new Response('',{status:404})}),{code:'unavailable'});assert.equal(n,1)
})
test('malformed result and aborted request do not yield success',async()=>{
 await assert.rejects(()=>submitStatus(target,cmd,undefined,async()=>Response.json({result:{status:'confirmed',revision:2,replayed:false}})),{code:'invalid-response'})
 const c=new AbortController();let n=0;await assert.rejects(()=>submitStatus(target,cmd,c.signal,async()=>{n++;c.abort();throw new Error('aborted')}));assert.equal(n,1)
})
