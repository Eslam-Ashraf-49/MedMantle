'use client'
import { useState } from 'react'
import { Info } from 'lucide-react'
import { fmt } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { match, Blank, Panel, Whats, Heading, Find, Tabs } from '@/ui/common'
import { Follow } from '@/ui/widgets/Follow'
export function Reminders(ctx: Ctx) {
  const { r, show, patient, jobs } = ctx
  const [q, setQ] = useState(''),
    [tab, change] = useState('الكل')
  return (
    <>
      <Heading title="المتابعات" subtitle="رسائل مقترحة حسب المواعيد ورصيد الباقة">
        <button className="secondary" onClick={() => show({ type: 'info' })}>
          <Info />
          آلية المتابعة
        </button>
      </Heading>
      <div className="note">
        <Whats /> محاكاة واتساب فقط. لن تُرسل رسائل لأي رقم.
      </div>
      <Panel title="قائمة المتابعة" side={<Find q={q} set={setQ} placeholder="اسم المريض" />}>
        <Tabs items={['الكل', 'متابعة', 'تذكير', 'تجديد', 'سجل المحاكاة']} at={tab} set={change} />
        {tab === 'سجل المحاكاة' ? (
          <>
            {r.messages
              .filter((m) => match(patient(m.pid).name, q))
              .map((m) => (
                <div className="entry" key={m.id}>
                  <b>
                    {patient(m.pid).name} · {m.type}
                  </b>
                  <p>{m.body}</p>
                  <small>{fmt(m.day)} · محاكاة فقط</small>
                </div>
              ))}
            {r.messages.length === 0 && <Blank text="لا توجد رسائل تجريبية بعد" />}
          </>
        ) : (
          <Follow
            ctx={ctx}
            items={jobs.filter(
              (j) => (tab === 'الكل' || j.type === tab) && match(patient(j.pid).name, q),
            )}
          />
        )}
      </Panel>
    </>
  )
}
