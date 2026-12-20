import type { Data, Pack, Visit, Profile } from './model'
import { shift } from './calendar'
export const openVisit = (v: Visit) => ['booked', 'confirmed', 'arrived'].includes(v.status)
export const unpaid = (r: Data, p: Pack) =>
  Math.round(
    (p.price - r.payments.filter((x) => x.pack === p.id).reduce((t, x) => t + x.amount, 0)) * 100,
  ) / 100
export const remaining = (p: Pack) => p.qty - p.used
export const active = (c: Profile, day: string) => !c.paused && c.due > day
export const subStatus = (c: Profile, day: string) =>
  c.paused ? 'موقوف' : c.due <= day ? 'منتهي' : c.trial ? 'تجريبي' : 'نشط'
export const packStatus = (p: Pack, day: string) =>
  remaining(p) === 0
    ? 'مكتملة'
    : p.expiry < day
      ? 'منتهية'
      : remaining(p) <= Math.max(1, p.qty * 0.1) || p.expiry <= shift(day, 7)
        ? 'قرب التجديد'
        : 'نشطة'
export const slots = Array.from(
  { length: 22 },
  (_, i) => String(9 + Math.floor(i / 2)).padStart(2, '0') + (i % 2 ? ':30' : ':00'),
)
export function freeSlot(
  r: Data,
  v: { pid: string; doctor: string; time: string; day: string },
  except = '',
) {
  return !r.visits.some(
    (x) =>
      x.id !== except &&
      x.day === v.day &&
      x.time === v.time &&
      x.status !== 'cancel' &&
      x.status !== 'missed' &&
      (x.doctor === v.doctor || x.pid === v.pid),
  )
}
