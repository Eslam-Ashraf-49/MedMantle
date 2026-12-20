'use client'
import { Plus } from 'lucide-react'
import { type Ctx } from '@/ui/types'
import { nav, Heading } from '@/ui/common'
import { Schedule } from '@/ui/widgets/AppointmentList'
export function Appointments(ctx: Ctx) {
  const { screen, show } = ctx
  const newVisit = (
    <button className="primary" onClick={() => show({ type: 'book' })}>
      <Plus />
      موعد جديد
    </button>
  )
  const title = nav.find((x) => x[0] === screen)![1]
  return (
    <>
      <Heading title={title} subtitle="الحجز ومتابعة الحضور بتوقيت القاهرة">
        {newVisit}
      </Heading>
      <Schedule ctx={ctx} />
    </>
  )
}
