import { type Pack, uid, check, unpaid } from '../clinic'
import { clean, amount, date, one, member } from './validation'
import type { Handler } from './contracts'
export const sellPack: Handler = ({ r, a, today }) => {
  const p = one(r.patients, a.pid)
  check(member(a.unit, ['جلسة', 'نبضة', 'زيارة']))
  const qty = amount(a.qty, 1, 1000000, true),
    price = amount(a.price),
    paid = amount(a.paid ?? 0, 0, price),
    expiry = date(a.expiry)
  check(expiry >= today, 'انتهاء الباقة يسبق تاريخ اليوم')
  const pack: Pack = {
    id: uid(),
    pid: p.id,
    service: clean(a.service),
    unit: a.unit,
    qty,
    used: 0,
    price,
    expiry,
    start: today,
    last: today,
    interval: amount(a.interval, 1, 365, true),
  }
  r.packs.unshift(pack)
  if (paid)
    r.payments.unshift({
      id: uid(),
      pid: p.id,
      pack: pack.id,
      amount: paid,
      method: clean(a.method || 'نقدي'),
      day: today,
    })
  return 'إضافة باقة'
}
export const recordPayment: Handler = ({ r, a, today }) => {
  const p = one(r.patients, a.pid)
  const pack = one(r.packs, a.pack)
  check(pack.pid === p.id)
  const n = amount(a.amount, 0.01)
  check(n <= unpaid(r, pack), 'المبلغ يتجاوز المتبقي على الباقة')
  r.payments.unshift({
    id: uid(),
    pid: p.id,
    pack: pack.id,
    amount: n,
    method: clean(a.method, 40),
    day: today,
  })
  return 'تسجيل دفعة'
}
