export const fmt = (s: string, wide = false) =>
  new Intl.DateTimeFormat(
    'ar-EG-u-nu-latn',
    wide
      ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'long', timeZone: 'UTC' },
  ).format(new Date(s + 'T12:00:00Z'))
export const dayName = (s: string) =>
  new Intl.DateTimeFormat('ar-EG', { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(s + 'T12:00:00Z'),
  )
export const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const money = (n: number) => num(n) + ' ج.م'
export const timeText = (s: string) =>
  (Number(s.slice(0, 2)) % 12 || 12) + s.slice(2) + (Number(s.slice(0, 2)) >= 12 ? ' م' : ' ص')
