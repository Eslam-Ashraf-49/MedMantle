import { uid, openVisit, remaining, check, shift, slots, freeSlot } from '../clinic'
import { clean, amount, date, one, member } from './validation'
import type { Handler } from './contracts'
export const book: Handler = ({ r, c, a, today, now }) => {
  const op = a.op
  const p = one(r.patients, a.pid)
  const v = op === 'reschedule' ? one(r.visits, a.id) : null
  if (v) check(openVisit(v) && v.pid === p.id, 'لا يمكن تعديل هذا الموعد')
  const day = date(a.day),
    time = clean(a.time, 5, 5),
    doctor = clean(a.doctor)
  check(
    day >= today && day <= shift(today, 730) && slots.includes(time) && c.doctors.includes(doctor),
    'اختَر موعدًا وطبيبًا متاحين',
  )
  check(day + time > today + now, 'اختَر موعدًا قادمًا')
  check(
    freeSlot(r, { pid: p.id, doctor, day, time }, v?.id),
    'الموعد محجوز للطبيب أو المريض بالفعل. اختر وقتًا آخر.',
    409,
  )
  const packId = v?.pack ?? a.pack
  const pack = packId ? one(r.packs, packId) : null
  if (pack) {
    check(
      pack.pid === p.id && pack.expiry >= day && remaining(pack) > 0,
      'الباقة غير متاحة في هذا التاريخ',
    )
    if (pack.unit !== 'نبضة')
      check(
        r.visits.filter((x) => x.pack === pack.id && x.id !== v?.id && openVisit(x) && x.day >= today)
          .length < remaining(pack),
        'كل الجلسات المتبقية محجوزة بالفعل',
      )
  }
  const base = { day, time, doctor, status: 'booked' as const }
  if (v) {
    Object.assign(v, base)
    return 'إعادة جدولة موعد'
  }
  r.visits.unshift({
    ...base,
    id: uid(),
    service: pack?.service || clean(a.service),
    pid: p.id,
    pack: pack?.id || '',
    units: 0,
    via: op === 'portal' ? 'حجز ذاتي' : 'العيادة',
  })
  return op === 'portal' ? 'حجز ذاتي تجريبي' : 'حجز موعد'
}
export const changeStatus: Handler = ({ r, role, a, today, queue }) => {
  const p = one(r.patients, a.pid)
  const v = one(r.visits, a.id)
  check(v.pid === p.id && openVisit(v), 'تم إغلاق هذه الزيارة بالفعل', 409)
  check(member(a.status, ['confirmed', 'arrived', 'done', 'missed', 'cancel']) && a.status !== v.status)
  if (['arrived', 'done', 'missed'].includes(a.status)) check(v.day <= today, 'هذا الموعد لم يحن بعد')
  if (a.status === 'done') {
    check(role !== 'desk', 'إتمام الجلسة متاح للطبيب والمدير', 403)
    if (v.pack) {
      const b = one(r.packs, v.pack)
      check(b.pid === p.id && b.expiry >= v.day, 'الباقة غير متاحة')
      const count = b.unit === 'نبضة' ? amount(a.units, 1, 1000000, true) : 1
      check(remaining(b) >= count, 'الرصيد لا يكفي لإتمام الجلسة')
      b.used += count
      b.last = b.last > v.day ? b.last : v.day
      v.units = count
    }
    if (p.consent)
      queue.stage(r.messages, {
        pid: p.id,
        day: today,
        event: 'complete-' + v.id,
        type: 'بعد الزيارة',
        body: 'أهلًا ' + p.name.split(' ')[0] + '، شكرًا لزيارتك. تقدر تحجز موعدك القادم من صفحة الحجز.',
      })
  }
  v.status = a.status
  return a.status === 'done' ? 'إتمام زيارة وتحديث الرصيد' : 'تغيير حالة موعد'
}
