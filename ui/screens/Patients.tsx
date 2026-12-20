'use client'
import { useState } from 'react'
import { Plus, ChevronLeft, UserRoundPlus } from 'lucide-react'
import { fmt, timeText, openVisit, remaining, canWrite } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { match, sortTime, Avatar, Blank, Panel, Heading, Find } from '@/ui/common'
export function Patients(ctx: Ctx) {
  const { role, r, c, show, today } = ctx
  const [q, setQ] = useState('')
  const newPat = canWrite(role, 'patient') ? (
    <button className="secondary" onClick={() => show({ type: 'patient' })}>
      <UserRoundPlus />
      إضافة مريض
    </button>
  ) : null
  const newVisit = (
    <button className="primary" onClick={() => show({ type: 'book' })}>
      <Plus />
      موعد جديد
    </button>
  )
  const livePacks = r.packs.filter((p) => remaining(p) && p.expiry >= today)
  const list = r.patients
    .filter((p) => match(p.name + p.phone, q))
    .sort((a, b) => b.since.localeCompare(a.since))
  return (
    <>
      <Heading title="ملفات المرضى" subtitle={r.patients.length + ' ملف في ' + c.name}>
        {newPat}
        {newVisit}
      </Heading>
      <Panel title="دليل المرضى" side={<Find q={q} set={setQ} placeholder="اسم أو رقم هاتف" />}>
        <div>
          {list.map((p) => {
            const b = livePacks.filter((b) => b.pid === p.id),
              v = r.visits
                .filter((v) => v.pid === p.id && v.day + v.time >= today + ctx.now && openVisit(v))
                .sort(sortTime)[0]
            return (
              <button
                key={p.id}
                className="patient-row"
                onClick={() => show({ type: 'file', pid: p.id })}
              >
                <Avatar s={p.name} />
                <span className="stack">
                  <b>{p.name}</b>
                  <small dir="ltr">{p.phone}</small>
                </span>
                <span className="hide-sm stack">
                  <small>الباقات النشطة</small>
                  <b>{b.length}</b>
                </span>
                <span className="stack">
                  <small>الموعد القادم</small>
                  <b>{v ? fmt(v.day) + ' · ' + timeText(v.time) : 'غير محدد'}</b>
                </span>
                <ChevronLeft size={17} />
              </button>
            )
          })}
          {!list.length && <Blank text="لا يوجد مريض مطابق" />}
        </div>
      </Panel>
    </>
  )
}
