export const iso = (d: Date) => d.toISOString().slice(0, 10)
export function shift(s: string, days: number) {
  let d = new Date(s + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return iso(d)
}
export function monthLater(s: string) {
  const d = new Date(s + 'T12:00:00Z'),
    day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 1)
  const last = new Date(d)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  d.setUTCDate(Math.min(day, last.getUTCDate()))
  return iso(d)
}
export function clock(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  )
  return { today: p.year + '-' + p.month + '-' + p.day, now: p.hour + ':' + p.minute }
}
