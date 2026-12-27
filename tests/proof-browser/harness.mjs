// Test harness ONLY: loopback ephemeral HTTP server and synthetic identities. Never imported by application routes.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { authenticateProofSession, proofTokenDigest, PROOF_SESSION_COOKIE } from '../../lib/foundation/proof-session.ts'
import { readFileSync } from 'node:fs'
import { Miniflare } from 'miniflare'
import { build } from 'esbuild'
import { handleCollectionHttp } from '../../lib/foundation/collection-http.ts'
import { handleOperationalHttp } from '../../lib/foundation/operational-http.ts'
import { handleAppointmentHttp } from '../../lib/foundation/appointment-http.ts'
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("local proof")}}',d1Databases:{DB:'synthetic-browser-proof'},d1Persist:false})
const db=await mf.getD1Database('DB');const schema=readFileSync(new URL('../../lib/foundation/sqlite-proof.sql',import.meta.url),'utf8')
for(const stmt of schema.replace(/^\s*--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean)){if(!stmt.startsWith('PRAGMA foreign_keys'))await db.prepare(stmt).run()}
for(const stmt of readFileSync(new URL('../../lib/foundation/sqlite-appointment-write-proof.sql',import.meta.url),'utf8').split(/^-- statement-break\s*$/m).map(s=>s.trim()).filter(Boolean))await db.prepare(stmt).run()
const run=(sql,...values)=>db.prepare(sql).bind(...values).run()
for(const tenant of ['tenant-a','tenant-b']){
 await run('INSERT INTO erp_tenants VALUES (?)',tenant)
 for(const branch of ['branch-a','branch-b']){
  await run('INSERT INTO erp_branches VALUES (?,?)',tenant,branch)
  await run('INSERT INTO erp_entitlements VALUES (?,?,?,?)',tenant,branch,'patient-book','active')
  for(let i=0;i<12;i++){
   const pid=`p-${branch}-${String(i).padStart(2,'0')}`,objectId=`dir-${String(i).padStart(2,'0')}`
   await run('INSERT INTO erp_patients VALUES (?,?)',tenant,pid);await run('INSERT INTO erp_branch_patients VALUES (?,?,?)',tenant,branch,pid)
   await run('INSERT INTO erp_object_index VALUES (?,?,?,?,?,?,?)',tenant,branch,'patient-book','patient-directory',objectId,pid,0)
   const name=tenant==='tenant-a'&&branch==='branch-a'&&i>0?`Synthetic ${String(i).padStart(2,'0')}`:`FORBIDDEN ${tenant} ${branch} ${i}`
   await run('INSERT INTO erp_operational_records (tenant_id,branch_id,resource,object_id,display_name) VALUES (?,?,?,?,?)',tenant,branch,'patient-directory',objectId,name)
   if(i===1||i===2){await run('INSERT INTO erp_object_index VALUES (?,?,?,?,?,?,?)',tenant,branch,'patient-book','appointments',`apt-0${i}`,pid,0);await run('INSERT INTO erp_operational_records (tenant_id,branch_id,resource,object_id,scheduled_at,appointment_status) VALUES (?,?,?,?,?,?)',tenant,branch,'appointments',`apt-0${i}`,`2027-01-0${i}T09:00:00Z`,i===1?'confirmed':'scheduled')}
  }
 }
}
await run('INSERT INTO erp_memberships VALUES (?,?,?,?,?)','tenant-a','test-user','staff',1,null)
await run('INSERT INTO erp_branch_members VALUES (?,?,?)','tenant-a','branch-a','test-user')
for(const resource of ['patient-directory','appointments'])await run('INSERT INTO erp_grants VALUES (?,?,?,?,?,?,?)','tenant-a','branch-a','test-user','patient-book',resource,'read','assigned')
for(let i=1;i<12;i++)await run('INSERT INTO erp_operational_assignments VALUES (?,?,?,?,?)','tenant-a','branch-a','test-user',`p-branch-a-${String(i).padStart(2,'0')}`,'patient-directory')
await run('INSERT INTO erp_operational_assignments VALUES (?,?,?,?,?)','tenant-a','branch-a','test-user','p-branch-a-01','appointments')
await run('INSERT INTO erp_operational_assignments VALUES (?,?,?,?,?)','tenant-a','branch-a','test-user','p-branch-a-02','appointments')
const assets=await build({entryPoints:['tests/proof-browser/entry.tsx'],bundle:true,write:false,outdir:'out',format:'iife',jsx:'automatic',tsconfig:'tsconfig.json',external:['/fonts/*'],define:{'process.env.NODE_ENV':'"production"'}})
const js=assets.outputFiles.find(f=>f.path.endsWith('.js')).contents,css=assets.outputFiles.find(f=>f.path.endsWith('.css')).contents
let enabled=true, fail=false, detailFail=false, delay=0, loseReply=false
let token='',digest=''
async function issue(){token=randomBytes(32).toString('base64url');digest=await proofTokenDigest(token);const now=(await db.prepare('SELECT unixepoch() AS value').first()).value;await run('INSERT INTO erp_proof_sessions VALUES (?,?,?,?,?,?,?)',digest,'tenant-a','branch-a','test-user',now,now+900,0)}
await issue()
const cookie=()=>`${PROOF_SESSION_COOKIE}=${token}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=900`
const deps=req=>({enabled,authenticatedIdentity:()=>authenticateProofSession(db,req.headers.cookie??null),database:db,now:()=>10})
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1')
 const send=(status,body,type='text/plain',extra={})=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store',...extra});res.end(body)}
 try{
 if(u.pathname==='/'&&req.method==='GET')return send(200,'<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/proof.css"><div id="root"></div><script defer src="/proof.js"></script></html>','text/html',{'Set-Cookie':cookie()})
 if(/^\/fonts\/plex-(arabic|latin)-(400|500|600|700)\.woff2$/.test(u.pathname))return send(200,readFileSync(new URL('../../public'+u.pathname,import.meta.url)),'font/woff2');if(u.pathname==='/proof.js')return send(200,js,'text/javascript');if(u.pathname==='/proof.css')return send(200,css,'text/css')
 // Test-only knobs; no external port, no real identities or credentials.
 if(u.pathname==='/__test/control'&&req.method==='POST'){
   const action=u.searchParams.get('action');if(action==='grant-edit')await run('INSERT INTO erp_grants VALUES (?,?,?,?,?,?,?)','tenant-a','branch-a','test-user','patient-book','appointments','update','assigned');else if(action==='revoke-edit')await run("DELETE FROM erp_grants WHERE user_id='test-user' AND resource='appointments' AND action='update'");else if(action==='lose-reply')loseReply=true;else if(action==='audit')return send(200,JSON.stringify(await db.prepare('SELECT count(*) AS n FROM erp_appointment_status_events').first()),'application/json');else if(action==='logout')await run('UPDATE erp_proof_sessions SET revoked=1 WHERE token_digest=?',digest);else if(action==='login'){await issue();return send(200,'ok','text/plain',{'Set-Cookie':cookie()})}else if(action==='disable')enabled=false;else if(action==='enable')enabled=true;else if(action==='fail')fail=true;else if(action==='recover')fail=false;else if(action==='fail-detail')detailFail=true;else if(action==='recover-detail')detailFail=false;else if(action==='revoke-one')await run('DELETE FROM erp_operational_assignments WHERE tenant_id=? AND branch_id=? AND user_id=? AND patient_id=? AND resource=?','tenant-a','branch-a','test-user','p-branch-a-03','patient-directory');else if(action==='delay')delay=250;else if(action==='fast')delay=0;else if(action==='revoke')await run('DELETE FROM erp_grants WHERE tenant_id=? AND branch_id=? AND user_id=? AND resource=?','tenant-a','branch-a','test-user','patient-directory');else return send(400,'invalid');return send(200,'ok')
 }
 if(u.pathname==='/api/patient-book/appointment-status'){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const result=await handleAppointmentHttp(new Request(new URL(req.url,'http://'+req.headers.host),{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}),deps(req));
  if(req.method==='POST'&&loseReply&&result.ok){loseReply=false;return send(503,'simulated response loss')}
  res.writeHead(result.status,Object.fromEntries(result.headers));return res.end(Buffer.from(await result.arrayBuffer()))
 }
 if(u.pathname==='/api/patient-book/operational/list'||u.pathname==='/api/patient-book/operational'){
  if(delay&&u.pathname.endsWith('/list'))await new Promise(r=>setTimeout(r,delay));if(fail||(detailFail&&!u.pathname.endsWith('/list')))return send(503,'no');const handler=u.pathname.endsWith('/list')?handleCollectionHttp:handleOperationalHttp;const result=await handler(new Request(u.toString(),{method:req.method,headers:req.headers}),deps(req));res.writeHead(result.status,Object.fromEntries(result.headers));return res.end(Buffer.from(await result.arrayBuffer()))
 }
 return send(404,'not found')
 }catch{return send(500,'test harness error')}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));console.log('PROOF_PORT='+server.address().port)
const stop=async()=>{server.close();await mf.dispose();process.exit(0)};process.on('SIGTERM',stop);process.on('SIGINT',stop)
