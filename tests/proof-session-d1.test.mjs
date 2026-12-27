import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { Miniflare } from 'miniflare'
import { authenticateProofSession, proofTokenDigest, PROOF_SESSION_COOKIE } from '../lib/foundation/proof-session.ts'
import { handleAppointmentHttp } from '../lib/foundation/appointment-http.ts'
import { handleOperationalHttp } from '../lib/foundation/operational-http.ts'
import { handleCollectionHttp } from '../lib/foundation/collection-http.ts'

const base=readFileSync(new URL('../lib/foundation/sqlite-proof.sql',import.meta.url),'utf8')
const write=readFileSync(new URL('../lib/foundation/sqlite-appointment-write-proof.sql',import.meta.url),'utf8')
const noData=async r=>{assert.equal(r.status,404);assert.deepEqual(await r.json(),{error:'unavailable'});assert.match(r.headers.get('cache-control'),/no-store/)}
const noAuth=async r=>{assert.equal(r.status,401);assert.deepEqual(await r.json(),{error:'authentication-required'});assert.match(r.headers.get('cache-control'),/no-store/)}
const randomToken=()=>randomBytes(32).toString('base64url')
const cookie=t=>`${PROOF_SESSION_COOKIE}=${t}`

test('opaque session boundary and same-statement fences on actual local D1', {timeout:120000}, async t=>{
 const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("synthetic")}}',d1Databases:{DB:'proof-session-d1'},d1Persist:false})
 try{
  const db=await mf.getD1Database('DB'),run=(s,...a)=>db.prepare(s).bind(...a).run(),first=(s,...a)=>db.prepare(s).bind(...a).first()
  for(const stmt of base.replace(/^\s*--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))if(!stmt.startsWith('PRAGMA foreign_keys'))await db.prepare(stmt).run()
  for(const stmt of write.split(/^-- statement-break\s*$/m).map(s=>s.trim()).filter(Boolean))await db.prepare(stmt).run()
  // The SAME actor is granted both tenants and both branches; a scoped session must still deny crossing.
  for(const tenant of ['a','b']){
   await run('INSERT INTO erp_tenants VALUES (?)',tenant);await run('INSERT INTO erp_memberships VALUES (?,?,?,?,?)',tenant,'actor','staff',1,null);await run('INSERT INTO erp_patients VALUES (?,?)',tenant,'p')
   for(const branch of ['x','y']){
    await run('INSERT INTO erp_branches VALUES (?,?)',tenant,branch);await run('INSERT INTO erp_branch_members VALUES (?,?,?)',tenant,branch,'actor');await run('INSERT INTO erp_branch_patients VALUES (?,?,?)',tenant,branch,'p');await run('INSERT INTO erp_entitlements VALUES (?,?,?,?)',tenant,branch,'patient-book','active')
    for(const id of ['apt','apt-2','apt-3']){await run('INSERT INTO erp_object_index VALUES (?,?,?,?,?,?,?)',tenant,branch,'patient-book','appointments',id,'p',1);await run('INSERT INTO erp_operational_records(tenant_id,branch_id,resource,object_id,scheduled_at,appointment_status) VALUES (?,?,?,?,?,?)',tenant,branch,'appointments',id,'2027-01-01T09:00:00Z','scheduled')}
    for(const action of ['read','update'])await run('INSERT INTO erp_grants VALUES (?,?,?,?,?,?,?)',tenant,branch,'actor','patient-book','appointments',action,'branch')
   }
  }
  const issue=async (tenant='a',branch='x',mode='active')=>{
   const token=randomToken(),digest=await proofTokenDigest(token),now=(await first('SELECT unixepoch() AS value')).value
   const issued=mode==='expired'?now-901:mode==='future'?now+300:now-1
   await run('INSERT INTO erp_proof_sessions VALUES (?,?,?,?,?,?,?)',digest,tenant,branch,'actor',issued,issued+900,mode==='revoked'?1:0)
   return {token,digest}
  }
  const active=await issue(),stale=await issue(),expired=await issue('a','x','expired'),revoked=await issue('a','x','revoked'),future=await issue('a','x','future')
  const revoke=async s=>run('UPDATE erp_proof_sessions SET revoked=1 WHERE token_digest=?',s.digest)
  const count=async()=> (await first('SELECT count(*) AS n FROM erp_appointment_status_events')).n
  const current=id=>first("SELECT appointment_status AS status,revision FROM erp_operational_records WHERE tenant_id='a' AND branch_id='x' AND object_id=?",id)
  const origin='https://proof.invalid',basePath='/api/patient-book/'
  const path=(kind='appointment-status',tenant='a',branch='x',id='apt')=>basePath+kind+'?'+new URLSearchParams({tenant,branch,...(kind==='operational/list'?{resource:'appointments',limit:'2'}:kind==='operational'?{resource:'appointments',id}:{id})})
  const selection=url=>url.includes('/operational/list?')?handleCollectionHttp:url.includes('/operational?')?handleOperationalHttp:handleAppointmentHttp
  const request=(url,{token=active.token,rawCookie,command,headers={},database=db,enabled=true}={})=>{
   const req=new Request(origin+url,{method:command?'POST':'GET',headers:{origin,'content-type':'application/json',...(rawCookie!==undefined?{cookie:rawCookie}:token?{cookie:cookie(token)}:{}),...headers},body:command?JSON.stringify(command):undefined})
   return selection(url)(req,{enabled,authenticatedIdentity:()=>authenticateProofSession(database,req.headers.get('cookie')),database})
  }
  const command=(key,status='confirmed',expectedRevision=0)=>({idempotencyKey:key,expectedRevision,status})
  await t.test('default off, forged identity headers, malformed/unknown/duplicate/expired/revoked/future cookies and no-store',async()=>{
   assert.equal((await request(path(),{enabled:false})).status,404)
   for(const kind of ['appointment-status','operational','operational/list']){const u=path(kind);await noAuth(await selection(u)(new Request(origin+u),{enabled:true,authenticatedIdentity:async()=>({userId:'actor'}),database:db}))}
   for(const kind of ['appointment-status','operational','operational/list']){
    const u=path(kind)
    for(const opts of [{token:null,headers:{'oai-authenticated-user-id':'actor','oai-authenticated-user-email':'synthetic@example.invalid'}},{token:'bad'},{token:randomToken()},{rawCookie:cookie(active.token)+'; '+cookie(active.token)},{token:expired.token},{token:revoked.token},{token:future.token}])await noAuth(await request(u,opts))
   }
   assert.equal(await count(),0)
  })
  await t.test('same actor other tenant and branch denied even with grants; own read/edit/list succeed',async()=>{
   for(const [tenant,branch] of [['b','x'],['a','y']]){
    await noData(await request(path('appointment-status',tenant,branch),{command:command('wrong-scope-0001')}))
    await noData(await request(path('operational',tenant,branch)))
    assert.deepEqual(await (await request(path('operational/list',tenant,branch))).json(),{items:[],nextCursor:null})
   }
   const own=await request(path());assert.equal(own.status,200);assert.deepEqual(await own.json(),{state:{status:'scheduled',revision:0}});assert.match(own.headers.get('cache-control'),/no-store/)
   assert.equal((await request(path('operational'))).status,200);assert.equal((await (await request(path('operational/list'))).json()).items.length,2)
  })
  // Pause the requested SQL after initial auth but before executing against D1.
  function gate(match){
   let enter,release,used=false
   const entered=new Promise(r=>enter=r),released=new Promise(r=>release=r)
   return {entered,release,db:{prepare(sql){const p=db.prepare(sql);return {bind(...args){const b=p.bind(...args);return {async first(){if(!used&&match(sql)){used=true;enter();await released}return b.first()},async all(){if(!used&&match(sql)){used=true;enter();await released}return b.all()}}}}}}}
  }
  await t.test('ordered session revoke commits after authentication but before write; no event or projection',async()=>{
   const g=gate(sql=>sql.includes('INSERT INTO erp_appointment_status_events'))
   const pending=request(path(),{token:stale.token,command:command('revoke-before-001'),database:g.db})
   try{await Promise.race([g.entered,new Promise((_,reject)=>setTimeout(()=>reject(new Error('write gate timeout')),5000))]);await revoke(stale)}finally{g.release()}
   await noData(await pending);assert.deepEqual(await current('apt'),{status:'scheduled',revision:0});assert.equal(await count(),0)
  })
  await t.test('revocation after authentication before protected object and collection statements yields no payload',async()=>{
   for(const kind of ['operational','operational/list','appointment-status']){
    const s=await issue(),g=gate(sql=>sql.startsWith('WITH'))
    const pending=request(path(kind),{token:s.token,database:g.db})
    try{await Promise.race([g.entered,new Promise((_,reject)=>setTimeout(()=>reject(new Error('read gate timeout')),5000))]);await revoke(s)}finally{g.release()}
    const response=await pending
    if(kind==='operational/list')assert.deepEqual(await response.json(),{items:[],nextCursor:null});else await noData(response)
   }
  })
  await t.test('write wins before revoke; exact replay under active session, then revoked replay returns no old result',async()=>{
   const c=command('commit-first-0001'),r=await request(path(),{command:c});assert.equal(r.status,200);assert.deepEqual(await r.json(),{result:{status:'confirmed',revision:1,replayed:false}});assert.equal(await count(),1)
   const retry=await request(path(),{command:c});assert.deepEqual(await retry.json(),{result:{status:'confirmed',revision:1,replayed:true}})
   // A replay is authenticated then paused before its SQL read; revoke now, not before authentication.
   const g=gate(sql=>sql.includes('JOIN erp_appointment_status_events e'))
   const pending=request(path(),{command:c,database:g.db});try{await Promise.race([g.entered,new Promise((_,reject)=>setTimeout(()=>reject(new Error('replay gate timeout')),5000))]);await revoke(active)}finally{g.release()}
   await noData(await pending);await noAuth(await request(path(),{command:c}));await noAuth(await request(path('operational')));assert.equal(await count(),1);assert.deepEqual(await current('apt'),{status:'confirmed',revision:1})
  })
  await t.test('ordered grant revoke before commit with valid cookie; read-only user cannot write',async()=>{
   const s=await issue(),g=gate(sql=>sql.includes('INSERT INTO erp_appointment_status_events'))
   const pending=request(path('appointment-status','a','x','apt-2'),{token:s.token,command:command('revoke-grant-0001'),database:g.db})
   try{await Promise.race([g.entered,new Promise((_,reject)=>setTimeout(()=>reject(new Error('grant gate timeout')),5000))]);await run("DELETE FROM erp_grants WHERE tenant_id='a' AND branch_id='x' AND user_id='actor' AND action='update'")}finally{g.release()}
   await noData(await pending);assert.deepEqual(await current('apt-2'),{status:'scheduled',revision:0});assert.equal(await count(),1)
   await noData(await request(path('appointment-status','a','x','apt-2'),{token:s.token,command:command('read-only-00001')}));assert.equal((await request(path('operational'),{token:s.token})).status,200)
  })
  await t.test('actual loopback HTTP cookie transport; forged headers cannot authenticate',async()=>{
   const s=await issue();const server=createServer(async(req,res)=>{try{const u=`http://127.0.0.1:${server.address().port}${req.url}`;const r=new Request(u,{headers:req.headers});const response=await selection(u)(r,{enabled:true,authenticatedIdentity:()=>authenticateProofSession(db,r.headers.get('cookie')),database:db});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))}catch{res.writeHead(500).end()}})
   await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const url=`http://127.0.0.1:${server.address().port}${path('operational')}`;await noAuth(await fetch(url,{headers:{'oai-authenticated-user-id':'actor','oai-authenticated-user-email':'fake@example.invalid'}}));const ok=await fetch(url,{headers:{cookie:cookie(s.token)}});assert.equal(ok.status,200);assert.match(ok.headers.get('cache-control'),/no-store/);await revoke(s);await noAuth(await fetch(url,{headers:{cookie:cookie(s.token)}}))}finally{await new Promise(resolve=>server.close(resolve))}
  })
 }finally{await mf.dispose()}
})
