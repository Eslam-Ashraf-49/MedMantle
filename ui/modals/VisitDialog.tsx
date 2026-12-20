'use client'
import { useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  Stethoscope,
  CircleCheck,
  Check,
  FileText,
  CheckCircle2,
} from 'lucide-react'
import { type Status, statusText, fmt, num, timeText, openVisit, remaining } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Badge, Field } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function VisitDialog(ctx: ModalProps) {
  const { pop: o, show, save, busy, role, r, today, patient } = ctx
  const { opened, file, person } = useFrame(ctx)
  const type = o.type

  const [amount, setAmount] = useState('')
  if (type === 'visit') {
    const v = r.visits.find((x) => x.id === o.id)!,
      b = r.packs.find((x) => x.id === v.pack),
      edit = openVisit(v)
    const status = (status: Status) =>
      save(
        { op: 'status', pid: v.pid, id: v.id, status, units: amount },
        { after: status === 'done' ? { type: 'visit', id: v.id } : null },
      )
    return opened(
      'تفاصيل الموعد',
      <>
        {person(v.pid)}
        <div className="flex between">
          <h2>{v.service}</h2>
          <Badge text={statusText[v.status]} />
        </div>
        <div className="data-box">
          <p>
            <CalendarDays size={17} />
            {fmt(v.day, true)} · {timeText(v.time)}
          </p>
          <p>
            <Stethoscope size={17} />
            {v.doctor} {v.via && ' · ' + v.via}
          </p>
          {b && (
            <button className="link" onClick={() => show({ type: 'bundle', id: b.id })}>
              المتبقي {num(remaining(b))} من {num(b.qty)} {b.unit} <ChevronLeft size={17} />
            </button>
          )}
        </div>
        {edit ? (
          <>
            <div className="btn-row">
              {v.status === 'booked' && (
                <button disabled={busy} className="secondary" onClick={() => status('confirmed')}>
                  <Check />
                  تأكيد الحجز
                </button>
              )}
              {v.day <= today && v.status !== 'arrived' && (
                <button disabled={busy} className="secondary" onClick={() => status('arrived')}>
                  تسجيل الوصول
                </button>
              )}
              <button
                className="secondary"
                onClick={() =>
                  show({
                    type: 'book',
                    pid: v.pid,
                    pack: v.pack,
                    id: v.id,
                    day: v.day < today ? today : v.day,
                    doctor: v.doctor,
                    time: v.time,
                    service: v.service,
                  })
                }
              >
                تعديل الموعد
              </button>
            </div>
            {v.day <= today && role !== 'desk' && (
              <>
                {b?.unit === 'نبضة' && (
                  <Field label="عدد النبضات المستخدمة">
                    <input
                      type="number"
                      min={1}
                      max={remaining(b)}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </Field>
                )}
                <button className="primary block" disabled={busy} onClick={() => status('done')}>
                  <CheckCircle2 />
                  {b
                    ? 'إنهاء الزيارة وخصم ' + (b.unit === 'نبضة' ? 'النبضات' : b.unit)
                    : 'إنهاء الزيارة'}
                </button>
              </>
            )}
            <div className="btn-row bottomline">
              {v.day <= today && (
                <button className="link" disabled={busy} onClick={() => status('missed')}>
                  تسجيل عدم الحضور
                </button>
              )}
              <button className="danger" disabled={busy} onClick={() => status('cancel')}>
                إلغاء الموعد
              </button>
            </div>
          </>
        ) : (
          <>
            {v.status === 'done' && (
              <div className="note">
                <CircleCheck size={18} />
                اكتملت الزيارة{b ? ' وخُصم ' + num(v.units) + ' ' + b.unit : ''}.{' '}
                {patient(v.pid).consent ? 'سُجلت محاكاة إشعار المتابعة.' : ''}
              </div>
            )}
            <div className="btn-row">
              {role !== 'desk' && v.status === 'done' && (
                <button
                  className="primary"
                  onClick={() => show({ type: 'note', pid: v.pid, visit: v.id })}
                >
                  <FileText />
                  إضافة التعليمات والروشتة
                </button>
              )}
              <button
                className="secondary"
                onClick={() =>
                  show({
                    type: 'book',
                    pid: v.pid,
                    pack: b && remaining(b) && b.expiry >= today ? b.id : '',
                  })
                }
              >
                موعد جديد
              </button>
            </div>
          </>
        )}
      </>,
      false,
      o.from ? file(v.pid) : undefined,
    )
  }

  return null
}
