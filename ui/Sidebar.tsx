'use client'
import {
  LayoutDashboard,
  Building2,
  Plus,
  ChevronDown,
  ChevronLeft,
  Stethoscope,
  X,
  Info,
} from 'lucide-react'
import { active } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { nav, navAllowed, brand } from '@/ui/common'
export function Sidebar({
  ctx,
  toggle,
  admin,
}: {
  ctx: Ctx
  toggle: (b: boolean) => void
  admin: boolean
}) {
  const { s, show, go, choose, c, role, today, screen, jobs } = ctx
  const available = s.list.find((x) => active(x, today))
  return (
    <aside>
      <div className="brand-line">
        {brand}
        <button className="icon mob" aria-label="إغلاق" onClick={() => toggle(false)}>
          <X />
        </button>
      </div>
      <button className="clinic-switch" onClick={() => show({ type: 'switch' })}>
        <span className="square">
          <Building2 size={21} />
        </span>
        <span>
          <b>{admin ? 'إدارة المنصة' : c.name}</b>
          <small>{admin ? 'كل العيادات' : c.location}</small>
        </span>
        <ChevronDown size={17} />
      </button>
      {admin ? (
        <>
          <h5>المنصة</h5>
          <button className="nav selected" onClick={() => go('admin')}>
            <LayoutDashboard />
            العيادات والاشتراكات
          </button>
          <button className="nav" onClick={() => show({ type: 'newClinic' })}>
            <Plus />
            إضافة عيادة
          </button>
          <h5>مساحات العيادات</h5>
          {s.list
            .filter((x) => active(x, today))
            .map((x) => (
              <button key={x.id} className="nav" onClick={() => choose(x.id)}>
                <Building2 />
                {x.name}
              </button>
            ))}
        </>
      ) : (
        <>
          <h5>القائمة الرئيسية</h5>
          {nav
            .filter(([k]) => navAllowed(role, k))
            .map(([k, label, Icon]) => (
              <div key={k}>
                {k === 'team' && <h5>الإدارة</h5>}
                <button className={'nav ' + (k === screen ? 'selected' : '')} onClick={() => go(k)}>
                  <Icon />
                  {label}
                  {k === 'messages' && jobs.length > 0 && <span className="counter">{jobs.length}</span>}
                </button>
              </div>
            ))}
        </>
      )}
      <div className="bottom-nav">
        {admin && available ? (
          <button className="nav admin-link" onClick={() => choose(available.id)}>
            <Stethoscope />
            العودة للعيادة
          </button>
        ) : (
          !admin && (
            <button className="nav admin-link" onClick={() => go('admin')}>
              <Building2 />
              إدارة المنصة
              <ChevronLeft size={16} />
            </button>
          )
        )}
        <button onClick={() => show({ type: 'info' })} className="demo">
          <span /> نسخة تجريبية خاصة
          <Info size={15} />
        </button>
      </div>
    </aside>
  )
}
