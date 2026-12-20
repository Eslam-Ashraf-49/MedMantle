'use client'
import { Search, Bell, ChevronDown, ShieldCheck, RefreshCw, Menu } from 'lucide-react'
import { roles } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { brand, Avatar } from '@/ui/common'
export function Header({
  ctx,
  toggle,
  admin,
}: {
  ctx: Ctx
  toggle: (b: boolean) => void
  admin: boolean
}) {
  const { s, show, choose, c, role, screen, jobs, busy } = ctx
  const user = admin ? 'مالك المنصة' : role === 'desk' ? 'فريق الاستقبال' : c.doctors[0]
  return (
    <header>
      <button aria-label="القائمة" className="icon mob" onClick={() => toggle(true)}>
        <Menu />
      </button>
      <div className="mob mini">
        {brand}
        <button className="mobile-label" onClick={() => show({ type: 'switch' })}>
          {admin ? 'المنصة' : c.name}
          <small>تجريبي</small>
        </button>
      </div>
      {!admin ? (
        <button
          className="search-link"
          aria-label="ابحث باسم المريض أو رقم الهاتف"
          aria-keyshortcuts="Control+k Meta+k"
          aria-haspopup="dialog"
          onClick={() => show({ type: 'search' })}
        >
          <Search size={20} />
          <span>ابحث باسم المريض أو رقم الهاتف</span>
          <kbd dir="ltr">Ctrl K</kbd>
        </button>
      ) : (
        <span className="desktop admin-top">
          <ShieldCheck size={20} /> لوحة مالك المنصة
        </span>
      )}
      <div className="head-tools">
        <button
          className="icon desktop"
          aria-label="تحديث البيانات"
          title="تحديث البيانات"
          onClick={() => choose(s.id, s.role, screen)}
        >
          <RefreshCw className={busy ? 'spin' : ''} size={18} />
        </button>
        {!admin && (
          <button aria-label="التنبيهات" className="icon bell" onClick={() => show({ type: 'alerts' })}>
            <Bell size={21} />
            {jobs.length > 0 && <i />}
          </button>
        )}
        <button
          className="profile"
          aria-label={
            admin
              ? 'مالك المنصة، وَصل، اختيار مساحة العمل'
              : `${user}، ${roles[role]}، الحساب وصلاحيات العرض`
          }
          aria-haspopup="dialog"
          onClick={() => show({ type: admin ? 'switch' : 'role' })}
        >
          <Avatar s={user} />
          <span>
            <b>{user}</b>
            <small>{admin ? 'وَصل' : roles[s.role]}</small>
          </span>
          <ChevronDown size={16} />
        </button>
      </div>
    </header>
  )
}
