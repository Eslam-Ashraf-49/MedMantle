'use client'
import {
  CalendarDays,
  Users,
  Layers3,
  Wallet,
  Plus,
  Bell,
  ChevronLeft,
  UserRoundPlus,
  BadgeCheck,
} from 'lucide-react'
import { fmt, shift, packStatus, remaining, canWrite } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { sum, Panel, Cash, Metric, Heading } from '@/ui/common'
import { Schedule } from '@/ui/widgets/AppointmentList'
import { Follow } from '@/ui/widgets/Follow'
import { Revenue } from '@/ui/widgets/Revenue'
import { BundleList } from '@/ui/widgets/BundleList'
export function Overview(ctx: Ctx) {
  const { role, r, show, today, go, jobs } = ctx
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
  const bookables = r.visits.filter((v) => v.status !== 'cancel' && v.status !== 'missed')
  const days = Array.from({ length: 7 }, (_, i) => shift(today, i - 6))
  const daily = bookables.filter((v) => v.day === today),
    done = daily.filter((v) => v.status === 'done').length
  const collect = (d: string) => sum(r.payments.filter((p) => p.day === d).map((p) => p.amount))
  const livePacks = r.packs.filter((p) => remaining(p) && p.expiry >= today)
  return (
    <>
      <Heading
        title="نظرة عامة"
        subtitle={
          <>
            <CalendarDays size={16} />
            {fmt(today, true)}
          </>
        }
      >
        {newPat}
        {newVisit}
      </Heading>
      <div className="metrics">
        <Metric
          title="مواعيد اليوم"
          icon={CalendarDays}
          color="teal"
          hint={done + ' مكتمل · ' + (daily.length - done) + ' متبقي'}
          value={daily.length}
          series={days.map((d) => bookables.filter((v) => v.day === d).length)}
          onClick={() => go('schedule')}
        />
        <Metric
          title="إجمالي المرضى"
          icon={Users}
          color="violet"
          hint={r.patients.filter((p) => p.since >= days[0]).length + ' جدد خلال أسبوع'}
          value={r.patients.length}
          series={days.map((d) => r.patients.filter((x) => x.since <= d).length)}
          onClick={() => go('patients')}
        />
        {role !== 'doctor' ? (
          <Metric
            title="تحصيلات اليوم"
            icon={Wallet}
            color="sky"
            hint={r.payments.filter((p) => p.day === today).length + ' عمليات دفع'}
            value={<Cash n={collect(today)} />}
            series={days.map(collect)}
            onClick={() => go('finance')}
          />
        ) : (
          <Metric
            title="جلسات مكتملة"
            icon={BadgeCheck}
            color="sky"
            value={done}
            hint="اليوم"
            series={days.map((d) => bookables.filter((v) => v.day === d && v.status === 'done').length)}
          />
        )}
        <Metric
          title="الباقات النشطة"
          icon={Layers3}
          color="orange"
          hint={livePacks.filter((p) => packStatus(p, today) === 'قرب التجديد').length + ' قرب التجديد'}
          value={livePacks.length}
          series={days.map((d) => livePacks.filter((p) => p.start <= d).length)}
          onClick={() => go('packs')}
        />
      </div>
      <div className="grid-home">
        <Schedule ctx={ctx} home />
        <div className="sidecol">
          <Panel
            cls="follow"
            title={
              <>
                تحتاج متابعة <em>{jobs.length}</em>
              </>
            }
            side={
              <span className="alarm">
                <Bell size={19} />
              </span>
            }
          >
            <Follow ctx={ctx} mini />
            {role !== 'doctor' && (
              <button className="foot-link" onClick={() => go('messages')}>
                عرض كل المتابعات <ChevronLeft size={16} />
              </button>
            )}
          </Panel>
          {role !== 'doctor' ? (
            <Revenue r={r} today={today} />
          ) : (
            <Panel title="الباقات القريبة من التجديد">
              <BundleList
                ctx={ctx}
                list={livePacks.filter((p) => packStatus(p, today) === 'قرب التجديد')}
              />
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}
