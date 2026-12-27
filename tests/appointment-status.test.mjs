import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { handleAppointmentHttp } from '../lib/foundation/appointment-http.ts'
import { handleOperationalHttp } from '../lib/foundation/operational-http.ts'
import { handleCollectionHttp } from '../lib/foundation/collection-http.ts'
const base=readFileSync(new URL('../lib/foundation/sqlite-proof.sql',import.meta.url),'utf8')
const write=readFileSync(new URL('../lib/foundation/sqlite-appointment-write-proof.sql',import.meta.url),'utf8')
function setup(){const sql=new DatabaseSync(':memory:');sql.exec(base);sql.exec(write);const run=(q,...a)=>sql.prepare(q).run(...a);const db={prepare(q){return {bind(...args){return {async first(){return sql.prepare(q).get(...args)??null},async all(){return {results:sql.prepare(q).all(...args)}}}}}}};
 for(const t of ['a','b']){
  run('INSERT INTO erp_tenants VALUES (?)',t)
  for(const b of ['x','y']){
   run('INSERT INTO erp_branches VALUES (?,?)',t,b);run('INSERT INTO erp_entitlements VALUES (?,?,?,?)',t,b,'patient-book','active')
   for(const p of ['p1','p2']){
    run('INSERT OR IGNORE INTO erp_patients VALUES (?,?)',t,p);run('INSERT INTO erp_branch_patients VALUES (?,?,?)',t,b,p)
    run('INSERT INTO erp_object_index VALUES (?,?,?,?,?,?,?)',t,b,'patient-book','appointments','apt-'+p,p,1)
    run('INSERT INTO erp_operational_records(tenant_id,branch_id,resource,object_id,scheduled_at,appointment_status) VALUES (?,?,?,?,?,?)',t,b,'appointments','apt-'+p,'2027-01-01T09:00:00Z','scheduled')
   }
  }
  for(const [u,k,p] of [['reception','staff',null],['branch-staff','staff',null],['read-only','staff',null],['update-only','staff',null],['owner','staff',null],['patient','patient','p1'],['support','platform-support',null]]){
   run('INSERT INTO erp_memberships VALUES (?,?,?,?,?)',t,u,k,1,p);for(const b of ['x','y'])run('INSERT INTO erp_branch_members VALUES (?,?,?)',t,b,u)
  }
 }
 const grant=(t,b,u,action,scope)=>run('INSERT INTO erp_grants VALUES (?,?,?,?,?,?,?)',t,b,u,'patient-book','appointments',action,scope)
 for(const u of ['reception','branch-staff','owner','patient','support'])for(const a of ['read','update']){if(u==='owner')continue;grant('a','x',u,a,u==='reception'?'assigned':'branch')}
 grant('a','x','read-only','read','branch');grant('a','x','update-only','update','branch')
 run('INSERT INTO erp_operational_assignments VALUES (?,?,?,?,?)','a','x','reception','p1','appointments')
 return {db,sql,run,grant}}
const origin='https://proof.example.test', path='/api/patient-book/appointment-status'
const command=(revision=0,status='confirmed',key='operation-key-0001')=>({expectedRevision:revision,status,idempotencyKey:key})
function req({method='POST',t='a',b='x',id='apt-p1',body=command(),headers={},extra={}}={}){
 const url=origin+path+'?'+new URLSearchParams({tenant:t,branch:b,id,...extra});return new Request(url,{method,headers:{origin,'content-type':'application/json',...headers},body:method==='POST'?JSON.stringify(body):undefined})
}
const serve=(db,actor,request=req(),options={})=>handleAppointmentHttp(request,{enabled:true,allowInjectedIdentityForTests:true,authenticatedIdentity:async()=>actor?{userId:actor}:null,database:db,now:()=>10,...options})
const projection=(sql,t='a',b='x',id='apt-p1')=>sql.prepare('SELECT appointment_status AS status,revision FROM erp_operational_records WHERE tenant_id=? AND branch_id=? AND object_id=?').get(t,b,id)
const count=sql=>sql.prepare('SELECT count(*) AS n FROM erp_appointment_status_events').get().n
async function unavailable(r){assert.equal(r.status,404);assert.deepEqual(await r.json(),{error:'unavailable'})}
test('editable state, atomic update and unchanged patient release/other records; exact audit and existing read/list integration',async()=>{
 const{db,sql}=setup();try{
 const before=await serve(db,'reception',req({method:'GET'}));assert.equal(before.status,200);assert.deepEqual(await before.json(),{state:{status:'scheduled',revision:0}})
 const result=await serve(db,'reception');assert.equal(result.status,200);assert.deepEqual(await result.json(),{result:{status:'confirmed',revision:1,replayed:false}});assert.match(result.headers.get('cache-control'),/no-store/)
 assert.deepEqual({...projection(sql)},{status:'confirmed',revision:1});for(const[t,b,id]of [['a','x','apt-p2'],['a','y','apt-p1'],['b','x','apt-p1']])assert.deepEqual({...projection(sql,t,b,id)},{status:'scheduled',revision:0})
 assert.equal(count(sql),1);const e=sql.prepare('SELECT * FROM erp_appointment_status_events').get();assert.equal(e.tenant_id,'a');assert.equal(e.branch_id,'x');assert.equal(e.actor_id,'reception');assert.equal(e.patient_id,'p1');assert.equal(e.object_id,'apt-p1');assert.equal(e.old_status,'scheduled');assert.equal(e.new_status,'confirmed');assert.equal(e.old_revision,0);assert.equal(e.new_revision,1);assert.equal(e.occurred_at,10)
 const deps={enabled:true,allowInjectedIdentityForTests:true,authenticatedIdentity:async()=>({userId:'reception'}),database:db};const old=await handleOperationalHttp(new Request(origin+'/api/patient-book/operational?tenant=a&branch=x&resource=appointments&id=apt-p1'),deps);assert.equal((await old.json()).item.status,'confirmed');const list=await handleCollectionHttp(new Request(origin+'/api/patient-book/operational/list?tenant=a&branch=x&resource=appointments'),deps);assert.equal((await list.json()).items[0].status,'confirmed')
 assert.equal(sql.prepare('SELECT released_to_patient FROM erp_object_index WHERE tenant_id=? AND branch_id=? AND object_id=?').get('a','x','apt-p1').released_to_patient,1)
 }finally{sql.close()}
});
test('exact replay does not change state/event count; cancellation, stale, terminal and conflicting key',async()=>{
 const{db,sql}=setup();try{assert.equal((await serve(db,'reception')).status,200);const replay=await serve(db,'reception');assert.deepEqual(await replay.json(),{result:{status:'confirmed',revision:1,replayed:true}});assert.equal(count(sql),1)
 await unavailable(await serve(db,'reception',req({body:command(0,'cancelled','operation-key-0001')})));await unavailable(await serve(db,'reception',req({body:command(0,'cancelled','operation-key-0002')})))
 const cancel=await serve(db,'reception',req({body:command(1,'cancelled','operation-key-0003')}));assert.deepEqual(await cancel.json(),{result:{status:'cancelled',revision:2,replayed:false}});assert.deepEqual({...projection(sql)},{status:'cancelled',revision:2});assert.equal(count(sql),2)
 const old=await serve(db,'reception');assert.deepEqual(await old.json(),{result:{status:'confirmed',revision:1,replayed:true}});assert.deepEqual({...projection(sql)},{status:'cancelled',revision:2});await unavailable(await serve(db,'reception',req({body:command(2,'confirmed','operation-key-0004')})));assert.equal(count(sql),2)
 }finally{sql.close()}
});
test('all unauthorized, missing, cross-scope and invalid transitions produce same 404 with no audit',async()=>{
 const{db,sql}=setup();try{for(const [a,opt]of [['reception',{id:'apt-p2'}],['reception',{id:'missing'}],['reception',{b:'y'}],['reception',{t:'b'}],['reception',{t:'missing'}],['owner',{}],['patient',{}],['support',{}],['read-only',{}],['update-only',{}]]){await unavailable(await serve(db,a,req(opt)));await unavailable(await serve(db,a,req({...opt,method:'GET'})))}assert.equal(count(sql),0)
 // An exact branch-wide read grant does not expand an assigned update grant.
 sql.prepare("UPDATE erp_grants SET patient_scope='branch' WHERE tenant_id='a' AND branch_id='x' AND user_id='reception' AND action='read'").run();await unavailable(await serve(db,'reception',req({id:'apt-p2'})))
 assert.equal((await serve(db,'branch-staff',req({id:'apt-p2'}))).status,200);assert.equal(count(sql),1);assert.equal(projection(sql,'a','x','apt-p2').status,'confirmed');
 // Same actor and idempotency key cannot be reused for another object even with branch scope.
 await unavailable(await serve(db,'branch-staff'));assert.equal(count(sql),1);assert.equal(projection(sql).status,'scheduled')
 }finally{sql.close()}
});
test('revocation and non-writing entitlement states deny new updates and replay, even with continuity',async()=>{
 const{db,sql,run,grant}=setup();try{assert.equal((await serve(db,'reception')).status,200)
 run('DELETE FROM erp_operational_assignments WHERE tenant_id=? AND branch_id=? AND user_id=?','a','x','reception');await unavailable(await serve(db,'reception'));await unavailable(await serve(db,'reception',req({body:command(1,'cancelled','operation-key-0002')})))
 run('INSERT INTO erp_operational_assignments VALUES (?,?,?,?,?)','a','x','reception','p1','appointments');run('DELETE FROM erp_grants WHERE tenant_id=? AND branch_id=? AND user_id=? AND action=?','a','x','reception','update');await unavailable(await serve(db,'reception'));grant('a','x','reception','update','assigned')
 run('UPDATE erp_memberships SET active=0 WHERE tenant_id=? AND user_id=?','a','reception');await unavailable(await serve(db,'reception'));run('UPDATE erp_memberships SET active=1 WHERE tenant_id=? AND user_id=?','a','reception');
 run('INSERT INTO erp_continuity_authorities VALUES (?,?,?,?)','a','x','owner','patient-book');run('INSERT INTO erp_continuity VALUES (?,?,?,?,?,?,?,?,?)','read-cont','a','x','reception','patient-book','read','owner',100,0)
 for(const status of ['suspended','export-only','closed']){run('UPDATE erp_entitlements SET state=? WHERE tenant_id=? AND branch_id=? AND module_id=?',status,'a','x','patient-book');await unavailable(await serve(db,'reception'));await unavailable(await serve(db,'reception',req({body:command(1,'cancelled','operation-key-0002')})));await unavailable(await serve(db,'reception',req({method:'GET'})))}
 assert.equal(count(sql),1);assert.equal(projection(sql).revision,1)
 }finally{sql.close()}
});
test('concurrent competing and duplicate requests produce one event per revision and one exact replay',async()=>{
 const{db,sql}=setup();try{const compete=await Promise.all([serve(db,'reception',req({body:command(0,'confirmed','operation-key-0001')})),serve(db,'branch-staff',req({body:command(0,'cancelled','operation-key-0002')}))]);assert.deepEqual(compete.map(x=>x.status).sort(),[200,404]);assert.equal(count(sql),1);const current=projection(sql);assert.equal(current.revision,1)
 if(current.status==='confirmed'){const duplicate=req({body:command(1,'cancelled','operation-key-0003')});const results=await Promise.all([serve(db,'reception',duplicate.clone()),serve(db,'reception',duplicate.clone())]);assert.equal(results[0].status,200);assert.equal(results[1].status,200);const payload=await Promise.all(results.map(x=>x.json()));assert.deepEqual(payload.map(x=>x.result.replayed).sort(),[false,true]);assert.equal(count(sql),2)}
 }finally{sql.close()}
});
test('DB constraints block direct status change, unauthorized event and audit tampering; atomic rollback on trigger failure',async()=>{
 const{db,sql,run}=setup();try{assert.throws(()=>run("UPDATE erp_operational_records SET appointment_status='confirmed',revision=1 WHERE tenant_id='a' AND branch_id='x' AND object_id='apt-p1'"),/appointment-event-required/)
 assert.throws(()=>run('INSERT INTO erp_appointment_status_events(tenant_id,branch_id,actor_id,object_id,patient_id,idempotency_key,old_status,new_status,old_revision,new_revision,occurred_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)','a','x','owner','apt-p1','p1','operation-key-9999','scheduled','confirmed',0,1,10),/appointment-event-denied/)
 sql.exec("CREATE TRIGGER synthetic_abort BEFORE UPDATE OF appointment_status ON erp_operational_records BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;")
 assert.equal((await serve(db,'reception')).status,503);assert.equal(count(sql),0);assert.equal(projection(sql).status,'scheduled');sql.exec('DROP TRIGGER synthetic_abort')
 assert.equal((await serve(db,'reception')).status,200);assert.throws(()=>run('DELETE FROM erp_appointment_status_events'),/append-only/);assert.throws(()=>run("UPDATE erp_appointment_status_events SET occurred_at=99"),/append-only/);assert.equal(count(sql),1)
 }finally{sql.close()}
});
test('strict request and CSRF guard, no identity override, wrong method, huge body and invalid JSON',async()=>{
 const{db,sql}=setup();try{await unavailable(await serve(db,'reception',req(),{enabled:false}));assert.equal((await serve(db,null)).status,401);assert.equal((await serve(db,'reception',req({method:'DELETE'}))).status,405);assert.equal((await serve(undefined,'reception')).status,503)
 for(const opt of [{extra:{patientId:'p1'}},{extra:{role:'owner'}},{extra:{action:'update'}},{extra:{resource:'appointments'}},{headers:{origin:'https://other.example'}},{headers:{origin:'null'}},{headers:{'sec-fetch-site':'cross-site'}},{headers:{'content-type':'text/plain'}},{body:{...command(),actorId:'reception'}},{body:command(-1)},{body:command(0,'completed')},{body:command(0,'confirmed','short')},{body:command(0,'confirmed','x'.repeat(1100))}])assert.equal((await serve(db,'reception',req(opt))).status,400)
 const bad=new Request(origin+path+'?tenant=a&branch=x&id=apt-p1',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{bad'});assert.equal((await serve(db,'reception',bad)).status,400)
 const duplicate=new Request(req({method:'GET'}).url+'&tenant=b');assert.equal((await serve(db,'reception',duplicate)).status,400)
 await unavailable(await serve(db,'owner',req({headers:{'oai-authenticated-user-id':'reception'}})));assert.equal(count(sql),0)
 }finally{sql.close()}
});

test('trial and grace retain exact update authority; missing write extension fails closed',async()=>{
 const {db,sql,run}=setup();try{for(const state of ['trial','grace']){run('UPDATE erp_entitlements SET state=? WHERE tenant_id=? AND branch_id=? AND module_id=?',state,'a','x','patient-book');assert.equal((await serve(db,'reception',req({method:'GET'}))).status,200)}
 assert.equal((await serve(db,'reception')).status,200);assert.equal(count(sql),1);
 const bare=new DatabaseSync(':memory:');bare.exec(base);const reader={prepare(q){return{bind(...values){return{async first(){return bare.prepare(q).get(...values)??null}}}}}};assert.equal((await serve(reader,'reception')).status,503);bare.close()
 }finally{sql.close()}
});
