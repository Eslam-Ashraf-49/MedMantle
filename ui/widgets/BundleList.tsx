'use client'
import { ChevronLeft } from 'lucide-react'
import { type Pack, fmt, packStatus } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { Blank, Badge, Progress } from '@/ui/common'
export function BundleList({
  ctx,
  list,
  withName = true,
}: {
  ctx: Ctx
  list: Pack[]
  withName?: boolean
}) {
  return (
    <div>
      {list.map((p) => (
        <button
          key={p.id}
          className="bundle"
          onClick={() => ctx.show({ type: 'bundle', id: p.id, from: !withName ? 'file' : '' })}
        >
          <span className="stack">
            <b>{withName ? ctx.patient(p.pid).name : p.service}</b>
            <small>{withName ? p.service : 'تنتهي ' + fmt(p.expiry)}</small>
          </span>
          <Progress p={p} />
          <Badge text={packStatus(p, ctx.today)} />
          <ChevronLeft size={18} />
        </button>
      ))}
      {!list.length && <Blank text="لا توجد باقات هنا" />}
    </div>
  )
}
