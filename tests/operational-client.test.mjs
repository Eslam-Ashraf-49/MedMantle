import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchOperationalPage, fetchOperationalItem, OperationalClientError } from '../lib/foundation/operational-client.ts'
const scope={tenantId:'a',branchId:'x',resource:'patient-directory'}
const item={resource:'patient-directory',id:'dir-a',patientId:'p-a',displayName:'Synthetic Name'}
const response = value=>async()=>Response.json(value)
test('typed client constructs only allowed same-origin GET parameters and no-store fetch',async()=>{
 const calls=[];const mock=async(url,init)=>{calls.push({url,init});return Response.json({items:[item],nextCursor:'dir-a'})};const signal=new AbortController().signal
 const r=await fetchOperationalPage({...scope,limit:1,search:'Synthetic Name'},signal,mock);assert.deepEqual(r,{items:[item],nextCursor:'dir-a'});const u=new URL(calls[0].url,'https://proof.test');assert.equal(u.pathname,'/api/patient-book/operational/list');assert.equal(u.searchParams.get('q'),'Synthetic Name');assert.deepEqual([...u.searchParams.keys()],['tenant','branch','resource','limit','q']);assert.equal(calls[0].init.credentials,'same-origin');assert.equal(calls[0].init.cache,'no-store');assert.equal(calls[0].init.redirect,'error');assert.equal(calls[0].init.signal,signal)
 for(const bad of [{...scope,limit:101},{...scope,limit:1,role:'owner'},{...scope,limit:1,after:"'"},{...scope,limit:1,resource:'appointments',search:'forged'}])await assert.rejects(()=>fetchOperationalPage(bad,signal,mock));assert.equal(calls.length,1)
});
test('typed client rejects fields outside allowlist, wrong resource, malformed cursor, oversized and unordered pages',async()=>{
 const different={resource:'appointments',id:'apt',patientId:'p-a',scheduledAt:'2027-01-01T09:00:00Z',status:'scheduled'};
 for(const invalid of [{items:[{...item,clinicalNote:'must not render'}],nextCursor:null},{items:[different],nextCursor:null},{items:[item],nextCursor:'hidden'},{items:[item,item],nextCursor:null},{items:[],nextCursor:'ghost'},{items:[item],nextCursor:null,total:99}])await assert.rejects(()=>fetchOperationalPage({...scope,limit:1},undefined,response(invalid)),e=>e instanceof OperationalClientError&&e.code==='invalid-response');
 await assert.rejects(()=>fetchOperationalPage({...scope,limit:3,after:'dir-z'},undefined,response({items:[item],nextCursor:null})),{code:'invalid-response'});
});
test('detail response must match exact selected resource and object, auth/network errors are generic',async()=>{
 assert.deepEqual(await fetchOperationalItem(scope,item.id,undefined,response({item})),item);
 await assert.rejects(()=>fetchOperationalItem(scope,'other',undefined,response({item})),{code:'invalid-response'});
 for(const [status,code]of [[401,'authentication-required'],[403,'unavailable'],[404,'unavailable'],[503,'request-failed']])await assert.rejects(()=>fetchOperationalPage({...scope,limit:1},undefined,async()=>new Response('UNTRUSTED SERVER DETAILS',{status})),e=>e.code===code&&!e.message.includes('UNTRUSTED'));
 assert.deepEqual(await fetchOperationalPage({...scope,limit:1},undefined,response({items:[],nextCursor:null})),{items:[],nextCursor:null});
});
