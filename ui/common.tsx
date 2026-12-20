'use client'
import { useEffect, useRef, type ReactNode, type FormEvent } from 'react'
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Layers3,
  Wallet,
  MessageCircle,
  UsersRound,
  Settings2,
  Search,
  ChevronRight,
  CalendarCheck2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { type Role, type Visit, type Pack, num, remaining } from '@/lib/clinic'
import { type Screen } from '@/ui/types'
export const nav: [Screen, string, LucideIcon][] = [
  ['home', 'نظرة عامة', LayoutDashboard],
  ['schedule', 'المواعيد', CalendarDays],
  ['patients', 'المرضى', Users],
  ['packs', 'الباقات والجلسات', Layers3],
  ['messages', 'المتابعات', MessageCircle],
  ['finance', 'المالية', Wallet],
  ['team', 'فريق العمل', UsersRound],
  ['settings', 'إعدادات العيادة', Settings2],
]
export const navAllowed = (role: Role, k: Screen) =>
  !(
    (role !== 'manager' && ['team', 'settings'].includes(k)) ||
    (role === 'doctor' && ['messages', 'finance'].includes(k))
  )
export const sum = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 100) / 100
export const match = (s: string, q: string) =>
  s.toLowerCase().replace(/[أإآ]/g, 'ا').includes(q.trim().toLowerCase().replace(/[أإآ]/g, 'ا'))
const names = (s: string) =>
  s
    .replace(/^د\.\s*/, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join(' ')
const tones = ['purple', 'aqua', 'peach', 'sky', 'rose', 'leaf']
const tint = (s: string) => tones[Array.from(s).reduce((t, l) => t + l.charCodeAt(0), 0) % tones.length]
export const sortTime = (a: Visit, b: Visit) => (a.day + a.time).localeCompare(b.day + b.time)
export const brand = (
  <div className="brand">
    <img alt="" src="/favicon.svg" />
    <b>وَصل</b>
  </div>
)
export function Avatar({ s, small = false }: { s: string; small?: boolean }) {
  return (
    <span aria-hidden="true" className={'avatar ' + tint(s) + (small ? ' small' : '')}>
      {names(s)}
    </span>
  )
}
export function Blank({
  text = 'لا توجد نتائج لهذه التصفية',
  children,
}: {
  text?: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <CalendarCheck2 size={30} />
      <span>{text}</span>
      {children}
    </div>
  )
}
export function Badge({ text }: { text: string }) {
  const tone = ['مؤكد', 'نشطة', 'نشط', 'مكتمل', 'مدفوع', 'متاح'].includes(text)
    ? 'mint'
    : ['في الانتظار', 'تجريبي', 'مكتملة', 'حجز ذاتي'].includes(text)
      ? 'blue'
      : ['ملغي', 'لم يحضر', 'منتهية', 'موقوف', 'منتهي'].includes(text)
        ? 'red'
        : 'amber'
  return (
    <span className={'badge ' + tone}>
      <i />
      {text}
    </span>
  )
}
export function Field({
  label,
  children,
  full = false,
}: {
  label: string
  children: ReactNode
  full?: boolean
}) {
  return (
    <label className={'field' + (full ? ' span' : '')}>
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Panel({
  title,
  children,
  side,
  cls = '',
}: {
  title: ReactNode
  children: ReactNode
  side?: ReactNode
  cls?: string
}) {
  return (
    <section className={'panel ' + cls}>
      <div className="panel-head">
        <h2>{title}</h2>
        {side}
      </div>
      {children}
    </section>
  )
}
export function Cash({ n }: { n: number }) {
  return (
    <span className="cash">
      <bdi>{num(n)}</bdi> <small>ج.م</small>
    </span>
  )
}
export function Progress({ p }: { p: Pack }) {
  return (
    <div className="progress">
      <div>
        <b>{num(remaining(p))}</b> من {num(p.qty)} {p.unit} متبقية
      </div>
      <div className="track">
        <i style={{ width: (100 * remaining(p)) / p.qty + '%' }} />
      </div>
    </div>
  )
}
export function Whats() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 21l1.4-5A9.3 9.3 0 1 1 8 19.6Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M8.2 6.9c.4-.2 1-.1 1.25.38l1.04 2.28c.15.4-.45 1.08-.87 1.53.77 1.46 1.95 2.44 3.4 3.03.48-.67 1.05-1.4 1.52-1.25l2.18 1.02c.57.28.37 1.25-.09 1.96-.72 1.1-2.34 1.45-4.54.48A11.41 11.41 0 0 1 7.1 11.5c-1.08-2.33-.15-4.15 1.1-4.6Z"
        fill="currentColor"
      />
    </svg>
  )
}
export function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values),
    min = Math.min(...values)
  const pt = values.map((v, i) => [
    (i * 96) / (values.length - 1),
    36 - 30 * ((v - min) / Math.max(max - min, 1)),
  ])
  let d = 'M' + pt[0].join(' ')
  for (let i = 1; i < pt.length; i++) {
    const a = pt[i - 1],
      b = pt[i]
    d += ' C' + (a[0] + 7) + ' ' + a[1] + ' ' + (b[0] - 7) + ' ' + b[1] + ' ' + b.join(' ')
  }
  return (
    <svg className="spark" viewBox="0 0 100 44" aria-hidden="true">
      <path d={d + ' V43 H0Z'} fill="currentColor" opacity=".075" />
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="2.6"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx="96" cy={pt[pt.length - 1][1]} r="3.2" fill="currentColor" />
    </svg>
  )
}
export function Metric({
  icon: Icon,
  title,
  value,
  hint,
  color,
  series,
  onClick,
}: {
  icon: LucideIcon
  title: string
  value: ReactNode
  hint: string
  color: string
  series?: number[]
  onClick?: () => void
}) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className={'metric ' + color}>
      <div className="metric-name">
        <span className="tint">
          <Icon size={20} />
        </span>
        {title}
      </div>
      <div className="number">{value}</div>
      <div className="metric-note">{hint}</div>
      {series && <Spark values={series} />}
    </button>
  )
}
export function Heading({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        <div className="subtitle">{subtitle}</div>
      </div>
      <div className="flex actions">{children}</div>
    </div>
  )
}
export function Find({
  q,
  set,
  placeholder,
}: {
  q: string
  set: (s: string) => void
  placeholder: string
}) {
  return (
    <label className="find">
      <Search size={18} />
      <input
        autoFocus={placeholder.startsWith('اكتب')}
        value={q}
        onChange={(e) => set(e.target.value)}
        autoComplete="off"
        placeholder={placeholder}
      />
      {q && (
        <button type="button" aria-label="مسح" onClick={() => set('')}>
          <X size={16} />
        </button>
      )}
    </label>
  )
}
export function Tabs({ items, at, set }: { items: string[]; at: string; set: (s: string) => void }) {
  return (
    <div className="tabs">
      {items.map((x) => (
        <button type="button" key={x} className={x === at ? 'picked' : ''} onClick={() => set(x)}>
          {x}
        </button>
      ))}
    </div>
  )
}
export function Form({
  on,
  submit,
  children,
  busy,
  wide = false,
}: {
  on: (o: Record<string, string>, f: FormData) => void
  submit: string
  children: ReactNode
  busy: boolean
  wide?: boolean
}) {
  return (
    <form
      className={'form' + (wide ? ' single' : '')}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        on(
          Object.fromEntries(
            Array.from(f.entries()).filter(
              (entry): entry is [string, string] => typeof entry[1] === 'string',
            ),
          ),
          f,
        )
      }}
    >
      {children}
      <button className="primary span" disabled={busy}>
        {busy ? 'جارٍ الحفظ…' : submit}
      </button>
    </form>
  )
}
export function PopupWindow({
  title,
  back,
  close,
  children,
  wide = false,
}: {
  title: string
  back?: () => void
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d?.close()
      document.body.style.overflow = prev
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          {back && (
            <button type="button" className="icon" aria-label="رجوع" onClick={back}>
              <ChevronRight />
            </button>
          )}
          <h2>{title}</h2>
          <button aria-label="إغلاق" type="button" className="icon" onClick={close}>
            <X size={21} />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  )
}
