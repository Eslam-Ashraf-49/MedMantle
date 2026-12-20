import type { Data } from './model'
import { shift } from './calendar'
import { fmt, timeText } from './format'
import { remaining, packStatus, openVisit } from './policies'
export type Task = { pid: string; id: string; type: string; reason: string; body: string; pack: string }
export function tasks(r: Data, today: string, now: string) {
  const result: Task[] = []
  const put = (pid: string, id: string, type: string, reason: string, body: string, pack = '') => {
    const p = r.patients.find((x) => x.id === pid)
    if (!p || r.messages.some((m) => m.event === id)) return
    result.push({ id, pid, type, reason, body: 'أهلًا ' + p.name.split(' ')[0] + '، ' + body, pack })
  }
  for (const b of r.packs) {
    const left = remaining(b)
    if (!left || b.expiry < today) continue
    const booked = r.visits.some((v) => v.pack === b.id && openVisit(v) && v.day + v.time >= today + now)
    const delay = Math.floor((Date.parse(today) - Date.parse(b.last)) / 86400000) - b.interval
    const misses = r.visits
      .filter((x) => x.pack === b.id && x.status === 'missed' && x.day >= b.last)
      .sort((a, b) => b.day.localeCompare(a.day))
    if (!booked && (delay > 0 || misses.length)) {
      put(
        b.pid,
        'return-' +
          b.id +
          '-' +
          b.used +
          '-' +
          (misses[0]?.id || '') +
          '-' +
          Math.max(0, Math.min(2, Math.floor(delay / 7))),
        'متابعة',
        misses.length ? 'لم يحضر الموعد الأخير' : 'متأخر ' + delay + ' يوم عن المتابعة',
        'تقدر تختار موعد مناسب للمتابعة من صفحة الحجز. لو محتاج مساعدة، تواصل مع الاستقبال.',
        b.id,
      )
    } else if (packStatus(b, today) === 'قرب التجديد') {
      put(
        b.pid,
        'renew-' + b.id,
        'تجديد',
        left === 1
          ? 'متبقي ' + b.unit + ' واحدة'
          : b.expiry <= shift(today, 7)
            ? 'تنتهي الباقة ' + fmt(b.expiry)
            : 'متبقي ' + left + ' ' + b.unit,
        'باقتك قربت تخلص. تقدر تتواصل مع الاستقبال لو حابب تجدّد.',
        b.id,
      )
    }
  }
  for (const v of r.visits) {
    if (
      v.status === 'missed' &&
      !v.pack &&
      !r.visits.some((x) => x.pid === v.pid && x.day >= v.day && openVisit(x))
    )
      put(
        v.pid,
        'miss-' + v.id,
        'متابعة',
        'لم يحضر الموعد الأخير',
        'تقدر تختار موعد جديد من صفحة الحجز.',
      )
    if (
      ['booked', 'confirmed'].includes(v.status) &&
      v.day + v.time > today + now &&
      v.day + v.time <= shift(today, 1) + now
    )
      put(
        v.pid,
        'remind-' + v.id + v.day + v.time,
        'تذكير',
        'الموعد ' + fmt(v.day) + '، ' + timeText(v.time),
        'بنفكّرك بموعدك يوم ' +
          fmt(v.day) +
          ' الساعة ' +
          timeText(v.time) +
          '. للتعديل تواصل مع الاستقبال.',
        v.pack,
      )
  }
  return result
}
