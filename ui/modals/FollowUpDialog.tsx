'use client'
import { type ModalProps } from '@/ui/types'
import { Blank, Whats } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function FollowUpDialog(ctx: ModalProps) {
  const { pop: o, show, save, busy, c, role, patient, jobs } = ctx
  const { opened, person } = useFrame(ctx)
  const type = o.type

  if (type === 'message') {
    const j = jobs.find((x) => x.id === o.id)
    if (!j) return opened('المتابعة', <Blank text="اكتملت المتابعة" />)
    const personData = patient(j.pid)
    return opened(
      'معاينة متابعة واتساب',
      <>
        {person(j.pid)}
        <p>{j.reason}</p>
        <div className="phone-preview">
          <div className="mini-clinic">
            <Whats />
            {c.name}
          </div>
          <div className="bubble">
            {j.body}
            {j.type !== 'تجديد' && (
              <button
                className="link block"
                onClick={() => show({ type: 'portal', pid: j.pid, pack: j.pack })}
              >
                جرّب الحجز الآن
              </button>
            )}
          </div>
        </div>
        {!personData.consent ? (
          <div className="warn">المريض لم يوافق على رسائل واتساب.</div>
        ) : (
          role !== 'doctor' && (
            <button
              disabled={busy}
              className="primary block"
              onClick={() => save({ op: 'message', event: j.id, pid: j.pid })}
            >
              تسجيل محاكاة الرسالة
            </button>
          )
        )}
        <small>معاينة فقط، لا يوجد إرسال فعلي.</small>
      </>,
    )
  }

  return null
}
