import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Miniflare } from 'miniflare'
import { handleCollectionHttp } from '../lib/foundation/collection-http.ts'
import { handleOperationalHttp } from '../lib/foundation/operational-http.ts'

const schema = readFileSync(new URL('../lib/foundation/sqlite-proof.sql', import.meta.url), 'utf8')

test('local D1 binding accepts the scoped SQL and denies export after custodian approval revocation', async () => {
  // Miniflare starts a local, ephemeral Worker/D1 runtime. No Cloudflare account, production data or network requests.
  const mf = new Miniflare({ modules: true, script: 'export default {fetch(){return new Response("local proof")}}', d1Databases: { DB: 'erp-proof-d1' }, d1Persist: false })
  try {
    const db = await mf.getD1Database('DB')
    for (const stmt of schema.replace(/^\s*--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean)) {
      if (stmt.startsWith('PRAGMA foreign_keys')) continue // D1 enforces foreign keys; SQLite fixture has the pragma.
      await db.prepare(stmt).run()
    }
    const run = (sql, ...values) => db.prepare(sql).bind(...values).run()
    for (const t of ['tenant-a','tenant-b']) {
      await run('INSERT INTO erp_tenants VALUES (?)', t)
      await run('INSERT INTO erp_branches VALUES (?,?)', t, 'branch-a')
      await run('INSERT INTO erp_patients VALUES (?,?)', t, 'patient-1')
      await run('INSERT INTO erp_branch_patients VALUES (?,?,?)', t, 'branch-a', 'patient-1')
      await run('INSERT INTO erp_entitlements VALUES (?,?,?,?)', t, 'branch-a', 'patient-book', 'active')
      await run('INSERT INTO erp_object_index VALUES (?,?,?,?,?,?,?)', t, 'branch-a', 'patient-book', 'patient-payment', 'pay-1', 'patient-1', 0)
      await run('INSERT INTO erp_operational_records (tenant_id,branch_id,resource,object_id,amount_minor,currency,payment_status) VALUES (?,?,?,?,?,?,?)',t,'branch-a','patient-payment','pay-1',4200,'EGP','paid')
    }
    for (const u of ['accountant','custodian']) {
      await run('INSERT INTO erp_memberships VALUES (?,?,?,?,?)','tenant-a',u,'staff',1,null)
      await run('INSERT INTO erp_branch_members VALUES (?,?,?)','tenant-a','branch-a',u)
    }
    for (const action of ['read','export']) await run('INSERT INTO erp_grants VALUES (?,?,?,?,?,?,?)','tenant-a','branch-a','accountant','patient-book','patient-payment',action,'branch')
    const deps = { enabled:true, allowInjectedIdentityForTests:true, authenticatedIdentity:async()=>({ userId:'accountant' }), database:db, now:()=>10 }
    const req = (tenant='tenant-a',mode='read')=>new Request('https://proof.example.test/api/patient-book/operational?'+new URLSearchParams({tenant,branch:'branch-a',resource:'patient-payment',id:'pay-1',mode}))
    const collection = (tenant='tenant-a',extra={})=>new Request('https://proof.example.test/api/patient-book/operational/list?'+new URLSearchParams({tenant,branch:'branch-a',resource:'patient-payment',limit:'1',...extra}))
    const page = await handleCollectionHttp(collection(),deps)
    assert.equal(page.status,200)
    assert.deepEqual(await page.json(),{items:[{resource:'patient-payment',id:'pay-1',patientId:'patient-1',amountMinor:4200,currency:'EGP',status:'paid'}],nextCursor:null})
    for (const query of [collection('tenant-b'),collection('tenant-a',{after:'pay-1'})]) assert.deepEqual(await (await handleCollectionHttp(query,deps)).json(),{items:[],nextCursor:null})
    const read = await handleOperationalHttp(req(),deps)
    assert.equal(read.status,200)
    assert.equal((await read.json()).item.amountMinor,4200)
    assert.equal((await handleOperationalHttp(req('tenant-b'),deps)).status,404)
    assert.equal((await handleOperationalHttp(req('tenant-a','export'),deps)).status,404)
    await run('INSERT INTO erp_export_custodians VALUES (?,?,?,?)','tenant-a','branch-a','custodian','patient-payment')
    await run('INSERT INTO erp_patient_export_approvals VALUES (?,?,?,?,?,?,?,?,?)','permit-1','tenant-a','branch-a','accountant','patient-1','patient-payment','custodian',100,0)
    const exported = await handleOperationalHttp(req('tenant-a','export'),deps)
    assert.equal(exported.status,200)
    assert.match(exported.headers.get('Content-Disposition'),/attachment/)
    await run('UPDATE erp_patient_export_approvals SET revoked=1 WHERE approval_id=?','permit-1')
    assert.equal((await handleOperationalHttp(req('tenant-a','export'),deps)).status,404)
    assert.equal((await handleOperationalHttp(req(),deps)).status,200)
    assert.equal((await handleOperationalHttp(req(),{...deps,enabled:false})).status,404)
    await run('DELETE FROM erp_grants WHERE tenant_id=? AND branch_id=? AND user_id=? AND action=?','tenant-a','branch-a','accountant','read')
    assert.deepEqual(await (await handleCollectionHttp(collection(),deps)).json(),{items:[],nextCursor:null})
  } finally { await mf.dispose() }
})
