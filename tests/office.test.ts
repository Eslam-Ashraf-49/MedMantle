import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { openOffice } from '../lib/composition'
import { tasks, shift, monthLater, remaining, unpaid, active } from '../lib/clinic'
function setup() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync('drizzle/0000_white_gladiator.sql', 'utf8'))
  const db = {
    prepare(query: string) {
      return {
        bind(...args: any[]) {
          const stmt = sql.prepare(query)
          return {
            run: () => stmt.run(...args),
            all: () => ({ results: stmt.all(...args) }),
            first: () => stmt.get(...args),
          }
        },
      }
    },
    async batch(queries: any[]) {
      sql.exec('BEGIN')
      try {
        const results = queries.map((q) => q.run())
        sql.exec('COMMIT')
        return results
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  } as any
  const day = '2026-12-19',
    user = (id: string) =>
      openOffice(db, { userId: id, email: id + '@example.test' }, { today: day, now: '14:00' })
  return { a: user('a'), b: user('b'), day, db }
}
test('two clinics, different accounts and inaccessible patient ids', async () => {
  const { a, b } = setup(),
    s = await a.get(),
    other = await a.get(s.list[1].id)
  assert.equal(s.list.length, 2)
  assert.equal(s.records.patients.length, 24)
  assert.ok(!other.records.patients.some((p) => s.records.patients.some((x) => x.id === p.id)))
  await assert.rejects(
    () => b.get(s.id),
    (e) => (e as any).code === 403,
  )
  await assert.rejects(() => b.act(s.id, 'manager', 0, { op: 'pause' }))
  await assert.rejects(() =>
    a.act(s.id, 'manager', 0, { op: 'pack', pid: other.records.patients[0].id }),
  )
  assert.equal((await a.get('admin')).records.patients.length, 0)
})
test('seat limits, hidden records, revocation and stale update', async () => {
  const { a, b } = setup(),
    s = await a.get(),
    emp = { display: 'موظف جديد', address: 'b@example.test', role: 'desk' }
  await a.act(s.id, '', 0, { op: 'seat', ...emp })
  const u = await b.get(s.id, 'manager')
  assert.equal(u.role, 'desk')
  assert.equal(u.records.notes.length, 0)
  assert.equal(u.list.find((x) => x.id === s.id)?.rate, 0)
  await assert.rejects(() => b.act(s.id, 'manager', 1, { op: 'pause' }))
  await assert.rejects(() =>
    b.act(s.id, 'manager', 1, { op: 'note', pid: s.records.patients[0].id, plan: 'test' }),
  )
  await assert.rejects(
    () => a.act(s.id, '', 0, { op: 'unseat', ...emp }),
    (e) => (e as any).code === 409,
  )
  await a.act(s.id, '', 1, { op: 'unseat', ...emp })
  await assert.rejects(() => b.get(s.id))
})
test('book late patient, prevent collision, charge once, log a simulated message', async () => {
  const { a, day } = setup(),
    s = await a.get(),
    r = s.records,
    job = tasks(r, day, '14:00').find(
      (x) => x.type === 'متابعة' && r.patients.find((p) => p.id === x.pid)?.consent,
    )!
  const b = r.packs.find((p) => p.id === job.pack)!,
    slot = { op: 'visit', pid: b.pid, pack: b.id, day, time: '19:30', doctor: s.list[0].doctors[0] }
  await a.act(s.id, '', 0, slot)
  const r2 = (await a.get(s.id)).records
  assert.ok(!tasks(r2, day, '14:00').some((t) => t.id === job.id))
  await assert.rejects(() =>
    a.act(s.id, '', 1, {
      ...slot,
      pid: r.patients.find((p) => p.id !== b.pid)!.id,
      pack: '',
      service: 'كشف',
    }),
  )
  const done = {
    op: 'status',
    pid: b.pid,
    id: r2.visits.find((v) => v.pack === b.id && v.time === '19:30')!.id,
    status: 'done',
  }
  await assert.rejects(() => a.act(s.id, 'desk', 1, done))
  await a.act(s.id, 'doctor', 1, done)
  await assert.rejects(() => a.act(s.id, '', 2, done))
  const end = (await a.get(s.id)).records
  assert.equal(remaining(end.packs.find((p) => p.id === b.id)!), remaining(b) - 1)
  assert.equal(end.messages.length, 1)
  assert.equal(end.packs.find((p) => p.id === b.id)!.price, b.price)
})
test('cash balance and monthly renewal stay distinct', async () => {
  const { a, day } = setup(),
    s = await a.get(),
    b = s.records.packs.find((p) => unpaid(s.records, p) > 0)!,
    balance = unpaid(s.records, b)
  const pay = { op: 'payment', pid: b.pid, pack: b.id, method: 'نقدي' }
  await assert.rejects(() => a.act(s.id, '', 0, { ...pay, amount: balance + 10 }))
  await a.act(s.id, '', 0, { ...pay, amount: balance })
  assert.equal(unpaid((await a.get()).records, b), 0)
  await a.act(s.id, '', 1, { op: 'pause' })
  assert.equal((await a.get(s.id)).id, 'admin')
  await assert.rejects(() => a.act(s.id, '', 2, { ...pay, amount: 100 }))
  await a.act(s.id, '', 2, { op: 'renew' })
  const end = await a.get(s.id)
  assert.equal(end.list[0].due, monthLater(s.list[0].due))
  assert.ok(active(end.list[0], day))
  assert.equal(unpaid(end.records, b), 0)
  assert.equal(monthLater('2028-01-31'), '2028-02-29')
})
test('no consent blocks messaging and repeated follow-ups are suppressed', async () => {
  const { a, day } = setup(),
    s = await a.get(),
    r = s.records
  const follow = tasks(r, day, '14:00').filter((t) => t.type === 'متابعة')
  const get = (consent: boolean) =>
    follow.find((t) => r.patients.find((p) => p.id === t.pid)?.consent === consent)!
  const send = (consent: boolean, v: number) =>
    a.act(s.id, '', v, { op: 'message', event: get(consent).id, pid: get(consent).pid })
  await assert.rejects(() => send(false, 0))
  await send(true, 0)
  await assert.rejects(() => send(true, 1))
})
test('new clinic opens empty for two weeks and simultaneous writes are serialized', async () => {
  const { a, day } = setup()
  await a.get()
  const { newId } = await a.act('admin', '', 0, {
    op: 'create',
    name: 'اختبار',
    doctor: 'محمد',
    specialty: 'تغذية',
    location: 'القاهرة',
    plan: 'بداية',
  })
  const s = await a.get(newId)
  assert.equal(s.records.patients.length, 0)
  assert.equal(s.list.find((c) => c.id === newId)!.due, shift(day, 14))
  const add = () => a.act(s.id, '', 0, { op: 'patient', name: 'نورا علي', phone: '00000000001' })
  const r = await Promise.allSettled([add(), add()])
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await a.get(newId)).records.patients.length, 1)
})

test('payment verification can fail without renewing a clinic or writing a receipt', async () => {
  const { a, db, day } = setup(),
    snap = await a.get()
  const create = (verify: any) =>
    openOffice(db, { userId: 'a', email: 'a@example.test' }, { today: day, now: '14:00' }, undefined, {
      subscriptions: { verify },
    })
  const renew = (verify: any, v = 0) => create(verify).act(snap.id, '', v, { op: 'renew' })
  await assert.rejects(
    () =>
      renew(async () => {
        throw new Error('declined')
      }),
    /declined/,
  )
  await assert.rejects(() => renew(async () => ({ reference: 'rx-1', amount: 1 })))
  assert.deepEqual((await a.get(snap.id)).list[0], snap.list[0])
  const accepted = async () => ({ reference: 'rx-1', amount: snap.list[0].rate })
  await renew(accepted)
  await assert.rejects(
    () => renew(accepted, 1),
    (e) => (e as any).code === 409,
  )
  assert.equal((await a.get(snap.id)).list[0].history.length, snap.list[0].history.length + 1)
})
test('a replaceable notification queue only sees approved generic text, not the chart', async () => {
  const { a, db, day } = setup(),
    s = await a.get()
  const events: string[] = []
  const doctor = openOffice(
    db,
    { userId: 'a', email: 'a@example.test' },
    { today: day, now: '15:00' },
    undefined,
    {
      notifications: {
        stage(outbox, m) {
          events.push(m.body)
          outbox.unshift({ ...m, id: 'stage1' })
        },
      },
    },
  )
  const record = { op: 'note', history: 'confidential patient details', rx: 'a private prescription' }
  await doctor.act(s.id, 'doctor', 0, { ...record, pid: s.records.patients.find((x) => x.consent)!.id })
  await doctor.act(s.id, 'doctor', 1, { ...record, pid: s.records.patients.find((x) => !x.consent)!.id })
  assert.equal(events.length, 1)
  assert.ok(!events[0].includes(record.rx) && !events[0].includes(record.history))
  assert.equal((await a.get(s.id, 'desk')).records.notes.length, 0)
})
test('pulse consumption is bounded, cancelled appointments never consume credit', async () => {
  const { a } = setup(),
    s = await a.get(),
    b = s.records.packs.find((x) => x.unit === 'نبضة')!,
    v = s.records.visits.find((x) => x.pack === b.id)!
  const update = (units: number, status: string) =>
    a.act(s.id, 'doctor', 0, { op: 'status', id: v.id, pid: b.pid, status, units })
  await assert.rejects(() => update(-1, 'done'))
  await assert.rejects(() => update(b.qty + 1, 'done'))
  await update(0, 'cancel')
  assert.equal((await a.get()).records.packs.find((x) => x.id === b.id)!.used, b.used)
})
test('photo upload and read require both a tenant and a clinical role', async () => {
  const { a, db, day } = setup(),
    s = await a.get()
  const memory = new Map<string, File>()
  const office = openOffice(
    db,
    { userId: 'a', email: 'a@example.test' },
    { today: day, now: '15:00' },
    undefined,
    {
      photos: {
        async put(k, f) {
          memory.set(k, f)
        },
        async get(k) {
          return { body: memory.get(k)!.stream(), contentType: 'image/png' }
        },
        async remove(k) {
          memory.delete(k)
        },
      },
    },
  )
  const upload = (as: string) =>
    office.act(
      s.id,
      as,
      0,
      { op: 'photo', pid: s.records.patients[0].id, title: 'قبل' },
      new File(['test'], 'test.png'),
    )
  await assert.rejects(() => upload('desk'))
  await upload('doctor')
  const key = (await a.get(s.id)).records.photos[0].id
  await assert.rejects(() => office.photo(s.id, 'desk', key))
  await assert.rejects(() => office.photo(s.list[1].id, 'manager', key))
  assert.equal((await office.photo(s.id, 'doctor', key)).contentType, 'image/png')
})

test('reception and patient preview both reject past times and duplicate online bookings', async () => {
  const { a, day } = setup(),
    s = await a.get(),
    pid = s.records.patients[0].id,
    doctor = s.list[0].doctors[0]
  const visit = { pid, doctor, service: 'متابعة', day, time: '09:00' }
  for (const op of ['portal', 'visit']) await assert.rejects(() => a.act(s.id, '', 0, { ...visit, op }))
  const upcoming = { ...visit, day: shift(day, 10), op: 'portal' }
  await a.act(s.id, '', 0, upcoming)
  await assert.rejects(() => a.act(s.id, '', 1, upcoming))
  const stored = (await a.get()).records.visits.filter((v) => v.via === 'حجز ذاتي')
  assert.equal(stored.length, 1)
})
