'use client'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { packStatus } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { nav, match, Panel, Heading, Find, Tabs } from '@/ui/common'
import { BundleList } from '@/ui/widgets/BundleList'
export function Packages(ctx: Ctx) {
  const { screen, role, r, show, today, patient } = ctx
  const [q, setQ] = useState(''),
    [tab, change] = useState('الكل')
  const title = nav.find((x) => x[0] === screen)![1]
  const list = r.packs
    .filter(
      (p) =>
        match(p.service + patient(p.pid).name, q) && (tab === 'الكل' || packStatus(p, today) === tab),
    )
    .sort((a, b) => a.expiry.localeCompare(b.expiry))
  return (
    <>
      <Heading title={title} subtitle="رصيد الجلسات والزيارات والنبضات لكل مريض">
        {role !== 'doctor' && (
          <button className="primary" onClick={() => show({ type: 'pack' })}>
            <Plus />
            باقة جديدة
          </button>
        )}
      </Heading>
      <Panel title="كل الباقات" side={<Find q={q} set={setQ} placeholder="المريض أو الخدمة" />}>
        <Tabs items={['الكل', 'نشطة', 'قرب التجديد', 'مكتملة', 'منتهية']} at={tab} set={change} />
        <BundleList ctx={ctx} list={list} />
      </Panel>
    </>
  )
}
