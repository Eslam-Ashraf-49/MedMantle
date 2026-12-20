'use client'
import { useState } from 'react'
import { type Data, money, dayName, shift } from '@/lib/clinic'
import { sum, Panel, Cash } from '@/ui/common'
export function Revenue({ r, today }: { r: Data; today: string }) {
  const [prior, setPrior] = useState(false)
  const days = Array.from({ length: 7 }, (_, i) => shift(today, i - 6 - (prior ? 7 : 0)))
  const vals = days.map((d) => sum(r.payments.filter((p) => p.day === d).map((p) => p.amount)))
  return (
    <Panel
      cls="revenue"
      title="التحصيلات"
      side={
        <select
          value={prior ? 'p' : 'n'}
          aria-label="الفترة"
          onChange={(e) => setPrior(e.target.value === 'p')}
        >
          <option value="n">آخر 7 أيام</option>
          <option value="p">الأسبوع السابق</option>
        </select>
      }
    >
      <div className="revenue-n">
        <Cash n={sum(vals)} />
      </div>
      <div className="bars">
        {days.map((d, i) => (
          <div key={d} className="column" tabIndex={0}>
            <span className="value">{money(vals[i])}</span>
            <i
              className={i === 6 ? 'recent' : ''}
              style={{ height: Math.max(2, (vals[i] / Math.max(...vals, 1)) * 94) + '%' }}
            />
            <small>{dayName(d).replace(/^ال/, '')}</small>
          </div>
        ))}
      </div>
    </Panel>
  )
}
