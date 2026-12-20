import { check, tasks } from '../clinic'
import { one } from './validation'
import type { Handler } from './contracts'
export const followUp: Handler = ({ r, a, today, now, queue }) => {
  const p = one(r.patients, a.pid)
  const t = one(tasks(r, today, now), a.event)
  check(t.pid === p.id && p.consent, 'موافقة المريض مطلوبة')
  queue.stage(r.messages, { pid: p.id, day: today, event: t.id, type: t.type, body: t.body })
  return 'محاكاة رسالة متابعة'
}
