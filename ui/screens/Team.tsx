'use client'
import { UserRoundPlus, PenLine, LockKeyhole } from 'lucide-react'
import { roles } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { nav, Blank, Panel, Heading } from '@/ui/common'
export function Team(ctx: Ctx) {
  const { screen, show, s } = ctx
  const title = nav.find((x) => x[0] === screen)![1]
  return (
    <>
      <Heading title={title} subtitle="تحديد من يقدر يفتح الملفات ويسجل الزيارات والدفعات">
        <button className="primary" onClick={() => show({ type: 'seat' })}>
          <UserRoundPlus />
          إضافة موظف
        </button>
      </Heading>
      <div className="note">
        <LockKeyhole size={19} />
        إضافة الصلاحية لا ترسل دعوة ولا تفتح الموقع الخاص لحسابات أخرى.
      </div>
      <Panel
        title="الصلاحيات"
        side={
          <button className="link" onClick={() => show({ type: 'role' })}>
            تجربة الأدوار
          </button>
        }
      >
        {Object.entries(roles).map(([k, v]) => (
          <div className="entry" key={k}>
            <b>{v}</b>
            <p>
              {k === 'manager'
                ? 'إدارة العيادة والفريق والملفات والمالية.'
                : k === 'doctor'
                  ? 'الجلسات والصور والملف الطبي من غير بيانات مالية.'
                  : 'الحجز والباقات والتحصيل والمتابعة من غير الملاحظات أو الصور الطبية.'}
            </p>
          </div>
        ))}
      </Panel>
      <Panel title="حسابات الفريق">
        {s.seats.map((x) => (
          <button className="payment" key={x.address} onClick={() => show({ type: 'seat', x })}>
            <span className="stack">
              <b>{x.display}</b>
              <small>{x.address}</small>
            </span>
            <span>{roles[x.role]}</span>
            <PenLine size={17} />
          </button>
        ))}
        {s.seats.length === 0 && <Blank text="لم تُضَف حسابات موظفين بعد" />}
      </Panel>
    </>
  )
}
