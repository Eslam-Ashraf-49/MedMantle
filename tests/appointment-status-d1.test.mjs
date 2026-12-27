import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { Miniflare } from 'miniflare'
import { handleAppointmentHttp } from '../lib/foundation/appointment-http.ts'
const base=readFileSync(new URL('../lib/foundation/sqlite-proof.sql',import.meta.url),'utf8')
const write=readFileSync(new URL('../lib/foundation/sqlite-appointment-write-proof.sql',import.meta.url),'utf8')
test('actual local D1 accepts conditional INSERT RETURNING + trigger, idempotent/concurrent status and audit proof',async()=>{
 const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("synthetic proof")}}',d1Databases:{DB:'appointment-write-proof-d1'},d1Persist:false});try{
 const db=await mf.getD1Database('DB');for(const stmt of base.replace(/^\s*--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))if(!stmt.startsWith('PRAGMA foreign_keys'))await db.prepare(stmt).run()
 for(const stmt of write.split(/^-- statement-break\s*$/m).map(s=>s.trim()).filter(Boolean))await db.prepare(stmt).run()
 const run=(s,...a)=>db.prepare(s).bind(...a).run(),first=(s,...a)=>db.prepare(s).bind(...a).first()
 for(const t of ['a','b']){await run('INSERT INTO erp_tenants VALUES (?)',t);for(const b of ['x','y']){await run('INSERT INTO erp_branches VALUES (?,?)',t,b);await run('INSERT INTO erp_entitlements VALUES (?,?,?,?)',t,b,'patient-book','active');for(const p of ['p1','p2']){await run('INSERT OR IGNORE INTO erp_patients VALUES (?,?)',t,p);await run('INSERT INTO erp_branch_patients VALUES (?,?,?)',t,b,p);await run('INSERT INTO erp_object_index VALUES (?,?,?,?,?,?,?)',t,b,'patient-book','appointments','apt-'+p,p,1);await run('INSERT INTO erp_operational_records(tenant_id,branch_id,resource,object_id,scheduled_at,appointment_status) VALUES (?,?,?,?,?,?)',t,b,'appointments','apt-'+p,'2027-01-01T09:00:00Z','scheduled')}}}
 for(const[u,k,p,scope]of [['reception','staff',null,'assigned'],['staff2','staff',null,'branch'],['patient','patient','p1','branch'],['owner','staff',null,null]]){await run('INSERT INTO erp_memberships VALUES (?,?,?,?,?)','a',u,k,1,p);await run('INSERT INTO erp_branch_members VALUES (?,?,?)','a','x',u);if(scope)for(const action of ['read','update'])await run('INSERT INTO erp_grants VALUES (?,?,?,?,?,?,?)','a','x',u,'patient-book','appointments',action,scope)}
 await run('INSERT INTO erp_operational_assignments VALUES (?,?,?,?,?)','a','x','reception','p1','appointments')
 const origin='https://proof.example.test';const request=(actor='reception',opts={})=>{const {t='a',b='x',id='apt-p1',method='POST',rev=0,status='confirmed',key='operation-key-0001',...other}=opts;return handleAppointmentHttp(new Request(origin+'/api/patient-book/appointment-status?'+new URLSearchParams({tenant:t,branch:b,id}),{method,headers:{origin,'content-type':'application/json'},body:method==='POST'?JSON.stringify({expectedRevision:rev,status,idempotencyKey:key}):undefined}),{enabled:true,allowInjectedIdentityForTests:true,authenticatedIdentity:async()=>({userId:actor}),database:db,now:()=>100,...other})}
 const current=()=>first("SELECT appointment_status AS status,revision FROM erp_operational_records WHERE tenant_id='a' AND branch_id='x' AND object_id='apt-p1'")
 const count=async()=> (await first('SELECT count(*) AS n FROM erp_appointment_status_events')).n
 for(const [u,opts] of [['reception',{t:'b'}],['reception',{b:'y'}],['reception',{id:'apt-p2'}],['patient',{}],['owner',{}]])assert.equal((await request(u,opts)).status,404)
 assert.deepEqual(await (await request('reception',{method:'GET'})).json(),{state:{status:'scheduled',revision:0}})
 // Force a real trigger failure then assert both the projection and audit were rolled back.
 await db.prepare("CREATE TRIGGER synthetic_abort BEFORE UPDATE OF appointment_status ON erp_operational_records BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;").run()
 assert.equal((await request()).status,503);assert.equal(await count(),0);assert.deepEqual(await current(),{status:'scheduled',revision:0});await run('DROP TRIGGER synthetic_abort')
 // Actual D1 simultaneous duplicate commands: one commit and one exact replay.
 const duo=await Promise.all([request(),request()]);assert.equal(duo[0].status,200);assert.equal(duo[1].status,200);const results=await Promise.all(duo.map(r=>r.json()));assert.deepEqual(results.map(x=>x.result.replayed).sort(),[false,true]);assert.equal(await count(),1);assert.deepEqual(await current(),{status:'confirmed',revision:1})
 // competing invalid stale vs valid cancellation, no cross-tenant effects
 const race=await Promise.all([request('staff2',{rev:0,status:'cancelled',key:'operation-key-0002'}),request('reception',{rev:1,status:'cancelled',key:'operation-key-0003'})]);assert.deepEqual(race.map(r=>r.status).sort(),[200,404]);assert.equal(await count(),2);assert.deepEqual(await current(),{status:'cancelled',revision:2});assert.deepEqual(await first("SELECT appointment_status AS status,revision FROM erp_operational_records WHERE tenant_id='b' AND branch_id='x' AND object_id='apt-p1'"),{status:'scheduled',revision:0})
 await assert.rejects(()=>run('DELETE FROM erp_appointment_status_events'),/append-only/);await assert.rejects(()=>run("UPDATE erp_operational_records SET appointment_status='confirmed',revision=3 WHERE tenant_id='a' AND branch_id='x' AND object_id='apt-p1'"),/appointment-event-required/)
 // Actual local HTTP transport against the real handler/D1, fixed synthetic identity only.
 const server=createServer(async(req,res)=>{try{const chunks=[];for await(const chunk of req)chunks.push(chunk);const localOrigin=`http://127.0.0.1:${server.address().port}`;const r=await handleAppointmentHttp(new Request(localOrigin+req.url,{method:req.method,headers:req.headers,body:req.method==='POST'?Buffer.concat(chunks):undefined}),{enabled:true,allowInjectedIdentityForTests:true,authenticatedIdentity:async()=>({userId:'reception'}),database:db,now:()=>100});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch{res.writeHead(500).end()}})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{
 const localOrigin=`http://127.0.0.1:${server.address().port}`;const edit=localOrigin+'/api/patient-book/appointment-status?tenant=a&branch=x&id=apt-p1';const get=await fetch(edit);assert.deepEqual(await get.json(),{state:{status:'cancelled',revision:2}});assert.match(get.headers.get('cache-control'),/no-store/)
 const input={method:'POST',headers:{origin:localOrigin,'content-type':'application/json'},body:JSON.stringify({expectedRevision:1,status:'cancelled',idempotencyKey:'operation-key-0003'})};const replay=await fetch(edit,input);assert.deepEqual(await replay.json(),{result:{status:'cancelled',revision:2,replayed:true}})
 const cross=await fetch(edit.replace('tenant=a','tenant=b'),input);assert.equal(cross.status,404);const csrf=await fetch(edit,{...input,headers:{...input.headers,origin:'https://other.example'}});assert.equal(csrf.status,400);assert.equal(await count(),2)
 }finally{await new Promise(resolve=>server.close(resolve))}
 await run('DELETE FROM erp_grants WHERE tenant_id=? AND branch_id=? AND user_id=? AND action=?','a','x','reception','update');assert.equal((await request()).status,404);assert.equal(await count(),2)
 }finally{await mf.dispose()}
});
