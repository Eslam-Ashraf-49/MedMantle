'use client'
import { LockKeyhole } from 'lucide-react'
import { type Task } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { Avatar, Blank, Badge, Whats } from '@/ui/common'
export function Follow({ ctx, mini = false, items }: { ctx: Ctx; mini?: boolean; items?: Task[] }) {
  const { patient, show, jobs, r } = ctx
  const list = items || jobs
  return (
    <div className="follow-list">
      {(mini ? list.slice(0, 4) : list).map((j) => {
        const p = patient(j.pid),
          b = r.packs.find((x) => x.id === j.pack)
        return (
          <div className="follow-row" key={j.id}>
            <button className="person" onClick={() => show({ type: 'file', pid: p.id })}>
              <Avatar s={p.name} />
              <span className="stack">
                <b>{p.name}</b>
                <small>
                  {j.reason}
                  {!mini && b ? ' · ' + b.service : ''}
                </small>
              </span>
            </button>
            {!mini && <Badge text={j.type} />}
            <button
              title={p.consent ? 'معاينة الرسالة' : 'موافقة الرسائل غير مسجلة'}
              aria-label={'متابعة ' + p.name}
              className={'whats ' + (!p.consent ? 'locked' : '')}
              onClick={() => show({ type: 'message', id: j.id })}
            >
              {p.consent ? <Whats /> : <LockKeyhole size={17} />}
            </button>
          </div>
        )
      })}
      {!list.length && <Blank text="لا توجد متابعات مستحقة الآن" />}
    </div>
  )
}
