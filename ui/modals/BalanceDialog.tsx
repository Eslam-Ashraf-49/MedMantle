'use client'
import { CalendarDays } from 'lucide-react'
import { fmt, money, packStatus, remaining, unpaid } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Badge, Progress } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function BalanceDialog(ctx: ModalProps) {
  const { pop: o, show, role, r, today } = ctx
  const { opened, file, person } = useFrame(ctx)
  const type = o.type

  if (type === 'bundle') {
    const b = r.packs.find((p) => p.id === o.id)!
    return opened(
      'تفاصيل الباقة',
      <>
        {person(b.pid)}
        <div className="flex between">
          <h2>{b.service}</h2>
          <Badge text={packStatus(b, today)} />
        </div>
        <div className="data-box">
          <Progress p={b} />
          <p>آخر تحديث للرصيد · {fmt(b.last)}</p>
          <p>انتهاء الباقة · {fmt(b.expiry, true)}</p>
          <p>المتابعة كل {b.interval} يوم</p>
          {role !== 'doctor' && (
            <div className="summary">
              <span>
                الإجمالي<b>{money(b.price)}</b>
              </span>
              <span>
                المدفوع<b>{money(b.price - unpaid(r, b))}</b>
              </span>
              <span>
                المتبقي<b>{money(unpaid(r, b))}</b>
              </span>
            </div>
          )}
        </div>
        <div className="btn-row">
          {remaining(b) > 0 && b.expiry >= today && (
            <button className="primary" onClick={() => show({ type: 'book', pid: b.pid, pack: b.id })}>
              <CalendarDays />
              حجز جلسة
            </button>
          )}
          {role !== 'doctor' && (
            <>
              {unpaid(r, b) > 0 && (
                <button className="secondary" onClick={() => show({ type: 'pay', id: b.id })}>
                  تسجيل دفعة
                </button>
              )}
              <button
                className="secondary"
                onClick={() => show({ type: 'pack', pid: b.pid, renew: b.id })}
              >
                تجديد الباقة
              </button>
            </>
          )}
        </div>
      </>,
      false,
      o.from ? file(b.pid) : undefined,
    )
  }

  return null
}
