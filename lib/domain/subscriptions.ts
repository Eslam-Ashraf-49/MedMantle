import {
  type Profile,
  type Action,
  type Seat,
  plans,
  uid,
  roles,
  check,
  shift,
  monthLater,
} from '../clinic'
import { clean, amount, isKey } from './validation'
import type { SubscriptionBilling } from '../application/ports'
export function profile(a: Action, today: string): Profile {
  check(isKey(a.plan, plans))
  const plan = a.plan as keyof typeof plans
  return {
    id: uid(),
    name: clean(a.name, 70, 2),
    location: clean(a.location, 80, 1),
    specialty: clean(a.specialty, 60),
    doctors: [clean(a.doctor, 60, 2)],
    paused: false,
    plan,
    rate: amount(a.rate ?? plans[plan], 1),
    trial: true,
    due: shift(today, 14),
    history: [],
    created: today,
  }
}
export async function changeSub(c: Profile, a: Action, today: string, billing: SubscriptionBilling) {
  if (a.op === 'renew') {
    const receipt = await billing.verify({
      clinic: c.id,
      amount: c.rate,
      currency: 'EGP',
      reference: a.reference === undefined ? undefined : clean(a.reference, 200),
    })
    check(receipt.amount === c.rate && !!receipt.reference, 'قيمة الإيصال لا تطابق سعر الخطة')
    check(!c.history.some((h) => h.reference === receipt.reference), 'تم تسجيل الإيصال من قبل', 409)
    c.due = monthLater(!c.trial && c.due > today ? c.due : today)
    c.trial = false
    c.paused = false
    c.history.unshift({ day: today, reference: receipt.reference, price: c.rate, plan: c.plan })
    return 'تسجيل اشتراك شهري تجريبي'
  }
  if (a.op === 'pause') {
    c.paused = !c.paused
    return c.paused ? 'إيقاف الاشتراك' : 'استئناف الاشتراك'
  }
  check(a.op === 'plan' && isKey(a.plan, plans))
  c.plan = a.plan
  c.rate = amount(a.rate, 1)
  return 'تعديل خطة الاشتراك'
}
export function seatInfo(a: Action): Seat {
  const address = clean(a.address, 180).toLowerCase()
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address) && isKey(a.role, roles), 'تأكد من البريد والدور')
  return { address, role: a.role, display: clean(a.display, 60, 2) }
}
