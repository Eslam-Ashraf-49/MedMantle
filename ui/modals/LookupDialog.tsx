'use client'
import { useState } from 'react'
import { type ModalProps } from '@/ui/types'
import { match, Blank, Find } from '@/ui/common'
import { Follow } from '@/ui/widgets/Follow'
import { useFrame } from '@/ui/modals/frame'
export function LookupDialog(ctx: ModalProps) {
  const { pop: o, go, role, r } = ctx
  const { opened, person } = useFrame(ctx)
  const type = o.type
  const [q, setQ] = useState('')
  if (type === 'alerts')
    return opened(
      'التنبيهات',
      <>
        <Follow ctx={ctx} />
        {role !== 'doctor' && (
          <button className="secondary block" onClick={() => go('messages')}>
            إدارة المتابعات
          </button>
        )}
      </>,
    )
  if (type === 'search') {
    const found = r.patients.filter((p) => match(p.name + p.phone, q))
    return opened(
      'البحث في المرضى',
      <>
        <Find q={q} set={setQ} placeholder="اكتب الاسم أو رقم الهاتف" />
        {found.slice(0, 20).map((x) => (
          <div key={x.id}>{person(x.id)}</div>
        ))}
        {!found.length && <Blank text="لا يوجد مريض بهذا الاسم أو الرقم" />}
      </>,
    )
  }

  return null
}
