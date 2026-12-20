'use client'
import { useState } from 'react'
import { CalendarDays, Plus, ChevronDown, ChevronLeft, ChevronRight, Ellipsis } from 'lucide-react'
import { statusText, fmt, timeText, dayName, shift, openVisit } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { match, sortTime, Avatar, Blank, Badge, Panel, Find } from '@/ui/common'
export function Schedule({ ctx, home = false }: { ctx: Ctx; home?: boolean }) {
  const { c, r, show, go, today, patient } = ctx
  const [day, setDay] = useState(today),
    [dr, doctor] = useState(''),
    [state, filter] = useState(''),
    [q, setQ] = useState('')
  const week = Array.from({ length: 7 }, (_, i) =>
    shift(day, i - ((new Date(day + 'T12:00Z').getUTCDay() + 1) % 7)),
  )
  const list = r.visits
    .filter(
      (v) =>
        v.day === day &&
        (!dr || v.doctor === dr) &&
        (!state || state === v.status) &&
        match(patient(v.pid).name + patient(v.pid).phone + v.service, q),
    )
    .sort(sortTime)
  return (
    <Panel
      cls="schedule"
      title={home && day === today ? 'مواعيد اليوم' : 'جدول المواعيد'}
      side={
        home ? (
          <button className="link" onClick={() => go('schedule')}>
            كل المواعيد <ChevronLeft size={16} />
          </button>
        ) : (
          <button className="secondary compact" onClick={() => setDay(today)}>
            اليوم
          </button>
        )
      }
    >
      {!home && (
        <div className="toolbar">
          <Find q={q} set={setQ} placeholder="ابحث عن موعد" />
          <select aria-label="الطبيب" value={dr} onChange={(e) => doctor(e.target.value)}>
            <option value="">كل الأطباء</option>
            {c.doctors.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select aria-label="الحالة" value={state} onChange={(e) => filter(e.target.value)}>
            <option value="">كل الحالات</option>
            {Object.entries(statusText).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="weekbar">
        <button className="icon" aria-label="الأسبوع السابق" onClick={() => setDay(shift(day, -7))}>
          <ChevronRight />
        </button>
        {week.map((d) => (
          <button
            key={d}
            className={'date-cell ' + (d === day ? 'chosen' : d === today ? 'thisday' : '')}
            onClick={() => setDay(d)}
          >
            <small>{dayName(d)}</small>
            <b>{Number(d.slice(-2))}</b>
            {r.visits.some((v) => v.day === d && openVisit(v)) && <i />}
          </button>
        ))}
        <button className="icon" aria-label="الأسبوع التالي" onClick={() => setDay(shift(day, 7))}>
          <ChevronLeft />
        </button>
      </div>
      <div className="list-title">
        <label className="datePicker">
          <CalendarDays size={16} />
          {fmt(day)}
          <ChevronDown size={14} />
          <input
            type="date"
            aria-label="تحديد يوم"
            value={day}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker()
              } catch {}
            }}
            onChange={(e) => {
              if (e.target.value && e.target.value.length === 10) setDay(e.target.value)
            }}
          />
        </label>
        <span>{list.length} موعد</span>
      </div>
      <div className="feed">
        {list.map((v) => (
          <button className="appointment" key={v.id} onClick={() => show({ type: 'visit', id: v.id })}>
            <span className="at">{timeText(v.time)}</span>
            <span className={'bar ' + v.status} />
            <Avatar s={patient(v.pid).name} />
            <span className="stack">
              <b>{patient(v.pid).name}</b>
              <small>{v.service}</small>
            </span>
            <span className="doctor">{v.doctor}</span>
            <Badge text={statusText[v.status]} />
            <Ellipsis className="more" size={19} />
          </button>
        ))}
        {!list.length && (
          <Blank text={q || dr || state ? 'لا توجد مواعيد مطابقة' : 'لا توجد مواعيد في هذا اليوم'}>
            {day >= today && (
              <button className="link" onClick={() => show({ type: 'book', day })}>
                حجز موعد <Plus size={16} />
              </button>
            )}
          </Blank>
        )}
      </div>
    </Panel>
  )
}
