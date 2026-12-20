'use client'
import { useState } from 'react'
import { Building2, Plus, ChevronLeft, Clock3, CalendarClock, Info } from 'lucide-react'
import { fmt, money, shift, active, subStatus } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { sum, match, Blank, Badge, Panel, Cash, Metric, Heading, Find, Tabs } from '@/ui/common'
export function Platform({ s, today, show, choose }: Ctx) {
  const [q, setQ] = useState(''),
    [tab, setTab] = useState('الكل')
  const all = s.list.filter((x) => x.owner),
    live = all.filter((x) => active(x, today) && !x.trial),
    trials = all.filter((x) => active(x, today) && x.trial),
    mrr = sum(live.map((c) => c.rate))
  const shown = all.filter(
    (c) =>
      match(c.name + c.specialty + c.location, q) && (tab === 'الكل' || subStatus(c, today) === tab),
  )
  return (
    <>
      <Heading title="إدارة المنصة" subtitle="اشتراكات العيادات وفواتيرها الشهرية">
        <button className="primary" onClick={() => show({ type: 'newClinic' })}>
          <Plus />
          إضافة عيادة
        </button>
      </Heading>
      <div className="metrics platform">
        <div className="income">
          <span>الإيراد الشهري المتكرر</span>
          <strong>
            <Cash n={mrr} />
          </strong>
          <small>من الاشتراكات النشطة فقط · تجريبي</small>
        </div>
        <Metric
          icon={Building2}
          title="العيادات المشتركة"
          color="teal"
          hint={'من إجمالي ' + all.length + ' عيادة'}
          value={live.length}
          onClick={() => setTab('نشط')}
        />
        <Metric
          icon={CalendarClock}
          title="الفترة التجريبية"
          color="violet"
          value={trials.length}
          hint="14 يوم لكل عيادة جديدة"
          onClick={() => setTab('تجريبي')}
        />
        <Metric
          icon={Clock3}
          title="تجديدات قريبة"
          color="orange"
          value={all.filter((c) => active(c, today) && c.due <= shift(today, 7)).length}
          hint="خلال 7 أيام، تشمل التجارب"
        />
      </div>
      <Panel title="العيادات" side={<Find q={q} set={setQ} placeholder="الاسم أو التخصص" />}>
        <Tabs items={['الكل', 'نشط', 'تجريبي', 'موقوف', 'منتهي']} at={tab} set={setTab} />
        {shown.map((c) => (
          <div key={c.id} className="clinic-row">
            <span className="square">
              <Building2 />
            </span>
            <span className="stack">
              <b>{c.name}</b>
              <small>
                {c.specialty} · {c.location}
              </small>
            </span>
            <span className="stack bill">
              <b>
                {c.plan} · {money(c.rate)}
              </b>
              <small>
                {c.trial ? 'نهاية التجربة' : 'موعد التجديد'} {fmt(c.due)}
              </small>
            </span>
            <Badge text={subStatus(c, today)} />
            <span className="flex">
              <button className="secondary compact" onClick={() => show({ type: 'sub', id: c.id })}>
                الاشتراك
              </button>
              {active(c, today) && (
                <button className="link" onClick={() => choose(c.id)}>
                  فتح العيادة <ChevronLeft size={16} />
                </button>
              )}
            </span>
          </div>
        ))}
        {!shown.length && <Blank text="لا توجد عيادات مطابقة" />}
      </Panel>
      <Panel title="سجل الاشتراكات" side={<span className="fine">تسجيل داخلي بدون تحصيل فعلي</span>}>
        {all
          .flatMap((c) => c.history.map((h, i) => ({ ...h, name: c.name, id: c.id + i })))
          .sort((a, b) => b.day.localeCompare(a.day))
          .map((x) => (
            <div className="payment" key={x.id}>
              <span className="stack">
                <b>{x.name}</b>
                <small>اشتراك شهري · {x.plan}</small>
              </span>
              <span>{fmt(x.day)}</span>
              <b>{money(x.price)}</b>
            </div>
          ))}
      </Panel>
      <div className="note">
        <Info size={18} /> الأسعار وفترة التجربة أمثلة قابلة للمراجعة. لم يتم ربط بوابة دفع.
      </div>
    </>
  )
}
