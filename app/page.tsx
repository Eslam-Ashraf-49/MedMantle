'use client'
import { Menu, CheckCircle2 } from 'lucide-react'
import { tasks } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { nav, brand } from '@/ui/common'
import { Dialogs } from '@/ui/modals/Dialogs'
import { Clinic } from '@/ui/screens/Clinic'
import { Platform } from '@/ui/screens/Platform'
import { useWorkspace } from '@/ui/useWorkspace'
import { Sidebar } from '@/ui/Sidebar'
import { Header } from '@/ui/Header'
export default function Home() {
  const { s, busy, screen, drawer, toggle, show, pop, toast, say, err, go, save, choose } =
    useWorkspace()
  if (!s)
    return (
      <div className="loading">
        {brand}
        {err ? (
          <>
            <p>{err}</p>
            <button className="primary" onClick={() => choose('')}>
              إعادة المحاولة
            </button>
          </>
        ) : (
          <span className="loader" />
        )}
      </div>
    )
  const r = s.records,
    c = s.list.find((x) => x.id === s.id) ?? s.list[0],
    { role, today, now } = s,
    admin = s.id === 'admin'
  const patient = (id: string) => r.patients.find((x) => x.id === id)!
  const jobs = tasks(r, today, now)
  const ctx: Ctx = { s, c, r, role, today, now, screen, go, show, busy, save, patient, jobs, choose }
  return (
    <div className={'shell ' + (drawer ? 'drawer' : '')}>
      {drawer && <button aria-label="إغلاق القائمة" className="shade" onClick={() => toggle(false)} />}
      <Sidebar ctx={ctx} toggle={toggle} admin={admin} />
      <div className="workspace">
        <Header ctx={ctx} toggle={toggle} admin={admin} />
        <main>
          {err && !pop && (
            <div className="warn">
              {err} <button onClick={() => choose(s.id, s.role, screen)}>تحديث</button>
            </div>
          )}
          {admin ? <Platform {...ctx} /> : <Clinic key={s.id + screen + s.role} {...ctx} />}
        </main>
        {!admin && (
          <div className="dock">
            {nav.slice(0, 4).map(([k, label, Icon], i) => (
              <button key={k} className={screen === k ? 'on' : ''} onClick={() => go(k)}>
                <Icon size={21} />
                {i === 3 ? 'الباقات' : i === 0 ? 'الرئيسية' : label}
              </button>
            ))}
            <button onClick={() => toggle(true)}>
              <Menu size={21} />
              المزيد
            </button>
          </div>
        )}
      </div>
      {pop && <Dialogs {...ctx} pop={pop} key={pop.type + (pop.id || pop.pid || '')} err={err} />}
      {toast && (
        <div role="status" className="toast" onClick={() => say('')}>
          <CheckCircle2 size={19} />
          {toast}
        </div>
      )}
    </div>
  )
}
