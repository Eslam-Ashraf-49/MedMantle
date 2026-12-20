'use client'
import { useState } from 'react'
import { Plus, ChevronLeft, WalletCards, ReceiptText, CalendarRange } from 'lucide-react'
import { fmt, unpaid } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { sum, match, Blank, Panel, Cash, Metric, Heading, Find, Tabs } from '@/ui/common'
export function Finance(ctx: Ctx) {
  const { r, show, today, patient } = ctx
  const [q, setQ] = useState(''),
    [tab, change] = useState('الكل')
  const collect = (d: string) => sum(r.payments.filter((p) => p.day === d).map((p) => p.amount))
  const month = r.payments.filter((p) => p.day.slice(0, 7) === today.slice(0, 7))
  const totalDue = sum(r.packs.map((p) => unpaid(r, p)))
  return (
    <>
      <Heading title="المالية" subtitle="دفعات المرضى وأرصدة الباقات بالجنيه المصري">
        <button className="primary" onClick={() => show({ type: 'pay' })}>
          <Plus />
          تسجيل دفعة
        </button>
      </Heading>
      <div className="metrics three">
        <Metric
          icon={WalletCards}
          title="تحصيلات اليوم"
          value={<Cash n={collect(today)} />}
          hint="كل طرق الدفع"
          color="teal"
        />
        <Metric
          icon={CalendarRange}
          title="تحصيلات الشهر"
          value={<Cash n={sum(month.map((p) => p.amount))} />}
          hint={month.length + ' عملية دفع'}
          color="violet"
        />
        <Metric
          icon={ReceiptText}
          title="المبالغ المستحقة"
          value={<Cash n={totalDue} />}
          hint="الرصيد غير المحصّل"
          color="orange"
        />
      </div>
      <Panel title="حركة الحساب" side={<Find q={q} set={setQ} placeholder="بحث باسم المريض" />}>
        <Tabs items={['الكل', 'المستحقات']} at={tab} set={change} />
        {tab === 'الكل' ? (
          <>
            {r.payments
              .filter((x) => match(patient(x.pid).name, q))
              .sort((a, b) => b.day.localeCompare(a.day))
              .map((x) => (
                <button
                  key={x.id}
                  className="payment"
                  onClick={() => show({ type: 'bundle', id: x.pack })}
                >
                  <span className="stack">
                    <b>{patient(x.pid).name}</b>
                    <small>
                      {r.packs.find((p) => p.id === x.pack)?.service} · {x.method}
                    </small>
                  </span>
                  <span>{fmt(x.day)}</span>
                  <b>
                    <Cash n={x.amount} />
                  </b>
                  <ChevronLeft size={17} />
                </button>
              ))}
            {!r.payments.some((x) => match(patient(x.pid).name, q)) && (
              <Blank text="لا توجد دفعات مطابقة" />
            )}
          </>
        ) : (
          <>
            {r.packs
              .filter((p) => unpaid(r, p) > 0 && match(patient(p.pid).name, q))
              .map((p) => (
                <button
                  key={p.id}
                  className="payment"
                  onClick={() => show({ type: 'pay', id: p.id, pid: p.pid })}
                >
                  <span className="stack">
                    <b>{patient(p.pid).name}</b>
                    <small>{p.service}</small>
                  </span>
                  <b>
                    <Cash n={unpaid(r, p)} />
                  </b>
                  <span className="link">سداد</span>
                </button>
              ))}
            {!r.packs.some((p) => unpaid(r, p) > 0 && match(patient(p.pid).name, q)) && (
              <Blank text="لا توجد مستحقات" />
            )}
          </>
        )}
      </Panel>
    </>
  )
}
