import { check, iso } from '../clinic'
export function clean(a: unknown, max = 90, min = 1) {
  check(
    typeof a === 'string' && a.trim().length >= min && a.trim().length <= max,
    'تأكد من طول النص والحقول المطلوبة',
  )
  return a.trim()
}
export function amount(a: unknown, min = 0, max = 99999999, integer = false) {
  check(
    ((typeof a === 'string' && a.trim() !== '') || typeof a === 'number') &&
      Number.isFinite(+a) &&
      +a >= min &&
      +a <= max &&
      (!integer || Number.isInteger(+a)),
    'القيمة المدخلة خارج النطاق المتاح',
  )
  check(Math.abs(+a * 100 - Math.round(+a * 100)) < 0.00001, 'استخدم رقمين عشريين كحد أقصى')
  return Math.round(+a * 100) / 100
}
export function date(s: unknown) {
  const f = clean(s, 10, 10)
  check(
    /^20\d\d-\d\d-\d\d$/.test(f) && Number.isFinite(Date.parse(f)) && iso(new Date(f)) === f,
    'التاريخ غير صحيح',
  )
  return f
}
export function one<T extends { id: string }>(arr: T[], id: unknown) {
  check(typeof id === 'string')
  const result = arr.find((x) => x.id === id)
  check(result, 'العنصر غير متاح في هذه العيادة', 404)
  return result
}

export function member<const T extends readonly string[]>(
  value: unknown,
  options: T,
): value is T[number] {
  return typeof value === 'string' && options.includes(value)
}
export function isKey<T extends object>(value: unknown, map: T): value is keyof T {
  return typeof value === 'string' && Object.hasOwn(map, value)
}
