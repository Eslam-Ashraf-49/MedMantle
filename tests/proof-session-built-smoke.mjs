// Run after npm run build. Isolated Miniflare worker loads the actual built routes; no external ingress/deploy.
import assert from 'node:assert/strict'
import { randomBytes,createHash } from 'node:crypto'
import { readFileSync,readdirSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { Miniflare } from 'miniflare'
const root=resolve('dist/server');const names=readdirSync(root,{recursive:true}).filter(name=>/\.m?js$/.test(name)&&name!=='index.js');const modules=['index.js',...names].map(name=>({type:'ESModule',path:join(root,name),contents:readFileSync(join(root,name),'utf8')}))
const make=enabled=>new Miniflare({modules,modulesRoot:root,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:{DB:'built-session-smoke'},r2Buckets:{BUCKET:'synthetic-bucket'},bindings:{ERP_ACCESS_PROOF:enabled?'1':'0'},d1Persist:false})
const endpoint='https://proof.invalid/api/patient-book/operational?tenant=a&branch=x&resource=appointments&id=apt'
const forged={'oai-authenticated-user-id':'actor','oai-authenticated-user-email':'test@example.invalid'}
const off=make(false);try{assert.equal((await off.dispatchFetch(endpoint,{headers:forged})).status,404);assert.equal((await off.dispatchFetch('https://proof.invalid/patient-book-proof',{headers:forged})).status,404)}finally{await off.dispose()}
const mf=make(true)
try{
 const db=await mf.getD1Database('DB'),run=(sql,...args)=>db.prepare(sql).bind(...args).run()
 for(const stmt of readFileSync('lib/foundation/sqlite-proof.sql','utf8').replace(/^\s*--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))if(!stmt.startsWith('PRAGMA foreign_keys'))await db.prepare(stmt).run()
 for(const stmt of readFileSync('lib/foundation/sqlite-appointment-write-proof.sql','utf8').split(/^-- statement-break\s*$/m).map(s=>s.trim()).filter(Boolean))await db.prepare(stmt).run()
 await run('INSERT INTO erp_tenants VALUES (?)','a');await run('INSERT INTO erp_branches VALUES (?,?)','a','x');await run('INSERT INTO erp_memberships VALUES (?,?,?,?,?)','a','actor','staff',1,null);await run('INSERT INTO erp_branch_members VALUES (?,?,?)','a','x','actor');await run('INSERT INTO erp_patients VALUES (?,?)','a','p');await run('INSERT INTO erp_branch_patients VALUES (?,?,?)','a','x','p');await run('INSERT INTO erp_entitlements VALUES (?,?,?,?)','a','x','patient-book','active');await run('INSERT INTO erp_object_index VALUES (?,?,?,?,?,?,?)','a','x','patient-book','appointments','apt','p',1);await run('INSERT INTO erp_operational_records(tenant_id,branch_id,resource,object_id,scheduled_at,appointment_status) VALUES (?,?,?,?,?,?)','a','x','appointments','apt','2027-01-01T09:00:00Z','scheduled');for(const action of ['read','update'])await run('INSERT INTO erp_grants VALUES (?,?,?,?,?,?,?)','a','x','actor','patient-book','appointments',action,'branch')
 const token=randomBytes(32).toString('base64url'),digest=createHash('sha256').update(token).digest('hex'),now=(await db.prepare('SELECT unixepoch() AS value').first()).value
 await run('INSERT INTO erp_proof_sessions VALUES (?,?,?,?,?,?,?)',digest,'a','x','actor',now,now+900,0)
 const headers={cookie:`__Host-medmantle-proof=${token}`}
 const forgedResponse=await mf.dispatchFetch(endpoint,{headers:forged});assert.equal(forgedResponse.status,401);assert.match(forgedResponse.headers.get('cache-control'),/no-store/)
 const page=await mf.dispatchFetch('https://proof.invalid/patient-book-proof',{headers});assert.equal(page.status,200);assert.match(page.headers.get('cache-control')??'',/no-store|no-cache|private/);assert.ok((await page.text()).includes('دفتر المرضى'));
 const own=await mf.dispatchFetch(endpoint,{headers});assert.equal(own.status,200);assert.equal((await own.json()).item.id,'apt');assert.match(own.headers.get('cache-control'),/no-store/)
 const list=await mf.dispatchFetch('https://proof.invalid/api/patient-book/operational/list?tenant=a&branch=x&resource=appointments',{headers});assert.equal(list.status,200);assert.equal((await list.json()).items.length,1)
 const edit=endpoint.replace('operational?','appointment-status?').replace('&resource=appointments','')
 const write=await mf.dispatchFetch(edit,{method:'POST',headers:{...headers,origin:'https://proof.invalid','content-type':'application/json'},body:JSON.stringify({expectedRevision:0,status:'confirmed',idempotencyKey:'built-smoke-key-001'})});assert.equal(write.status,200);assert.equal((await write.json()).result.revision,1)
 await run('UPDATE erp_proof_sessions SET revoked=1 WHERE token_digest=?',digest)
 for(const url of [endpoint,edit, 'https://proof.invalid/api/patient-book/operational/list?tenant=a&branch=x&resource=appointments']){const denied=await mf.dispatchFetch(url,{headers:{...headers,...forged}});assert.equal(denied.status,401);assert.equal((await denied.json()).error,'authentication-required')}
 assert.equal((await mf.dispatchFetch('https://proof.invalid/patient-book-proof',{headers:forged})).status,404)
 assert.equal((await db.prepare('SELECT count(*) AS n FROM erp_appointment_status_events').first()).n,1)
 console.log('PASS: built worker routes, default-off, spoofed headers rejected, scoped cookie read/list/write, revoke denies all protected endpoints, no new event; local synthetic D1 only')
}finally{await mf.dispose()}
