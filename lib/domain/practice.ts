import { uid, openVisit, check } from '../clinic'
import { clean, one } from './validation'
import type { Handler } from './contracts'
export const updateClinic: Handler = ({ r, c, a, today }) => {
  c.name = clean(a.name, 70, 2)
  c.location = clean(a.location, 80, 1)
  c.specialty = clean(a.specialty, 60)
  const doctors = [
    ...new Set(
      clean(a.doctors, 900)
        .split(/[\n,،]/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ]
  check(
    doctors.length > 0 && doctors.length <= 30 && doctors.every((d) => d.length <= 60),
    'راجع قائمة الأطباء',
  )
  check(
    !r.visits.some((v) => v.day >= today && openVisit(v) && !doctors.includes(v.doctor)),
    'للطبيب مواعيد مسجلة. أعد جدولتها قبل حذفه.',
  )
  c.doctors = doctors
  return 'تعديل بيانات العيادة'
}
export const savePatient: Handler = ({ r, a, today }) => {
  const phone = clean(a.phone, 22, 8).replace(/[\s()-]/g, '')
  check(/^\+?\d{8,15}$/.test(phone), 'رقم الهاتف غير صحيح')
  check(
    !r.patients.some((p) => p.phone === phone && p.id !== a.pid),
    'رقم الهاتف مسجل بالفعل في هذه العيادة',
  )
  const input = { name: clean(a.name, 70, 2), phone, consent: a.consent === true }
  if (a.pid) {
    Object.assign(one(r.patients, a.pid), input)
    return 'تحديث ملف المريض'
  }
  r.patients.unshift({ id: uid(), since: today, ...input })
  return 'إضافة مريض'
}
