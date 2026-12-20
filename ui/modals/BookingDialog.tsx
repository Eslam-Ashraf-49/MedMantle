'use client'
import { useState } from 'react'
import { CircleCheck, Globe } from 'lucide-react'
import { fmt, num, timeText, shift, remaining, slots, freeSlot } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Blank, Field, Form } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function BookingDialog(ctx: ModalProps) {
  const { pop: o, show, save, busy, c, role, r, today, now, patient } = ctx
  const { opened, file, person, close } = useFrame(ctx)
  const type = o.type
  const [pid, setPid] = useState<string>(o.pid || ''),
    [packId, setPack] = useState<string>(o.pack || ''),
    [day, setDay] = useState<string>(
      (o.day || today) <= today && now >= '19:30' ? shift(today, 1) : o.day || today,
    ),
    [doctor, setDr] = useState<string>(o.doctor || c.doctors[0]),
    [time, setTime] = useState<string>(o.time || '')
  const p = patient(pid)
  const pick = (
    <Field label="المريض" full>
      <select
        required
        value={pid}
        onChange={(e) => {
          setPid(e.target.value)
          setPack('')
          setTime('')
        }}
      >
        <option value="">اختر المريض</option>
        {[...r.patients]
          .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
          .map((p) => (
            <option value={p.id} key={p.id}>
              {p.name} · {p.phone}
            </option>
          ))}
      </select>
    </Field>
  )
  if (type === 'book' || type === 'portal') {
    const portal = type === 'portal',
      editing = !!o.id
    const packs = r.packs.filter((p) => p.pid === pid && p.expiry >= today && remaining(p) > 0)
    const b = packs.find((p) => p.id === packId)
    const possible = slots.filter(
      (t) => day + t > today + now && freeSlot(r, { pid, doctor, day, time: t }, o.id),
    )
    return opened(
      portal ? 'تجربة حجز المريض' : editing ? 'إعادة جدولة الموعد' : 'حجز موعد جديد',
      r.patients.length ? (
        <Form
          busy={busy}
          submit={portal ? 'تأكيد الحجز التجريبي' : editing ? 'حفظ الموعد' : 'حجز الموعد'}
          on={(a) =>
            save(
              {
                op: portal ? 'portal' : editing ? 'reschedule' : 'visit',
                pid,
                doctor,
                time,
                day,
                service: a.service,
                pack: b?.id || '',
                id: o.id,
              },
              { after: portal ? { type: 'success', day, time } : null },
            )
          }
        >
          {portal ? (
            <div className="note span">
              <Globe size={20} />
              {c.name} · معاينة داخلية لحجز {p.name} من الموبايل
            </div>
          ) : editing ? (
            <div className="span">{person(pid)}</div>
          ) : (
            pick
          )}
          {pid && packs.length > 0 && !editing && (
            <Field label="الباقة" full>
              <select
                value={b?.id || ''}
                onChange={(e) => {
                  setPack(e.target.value)
                  setTime('')
                }}
              >
                <option value="">زيارة مستقلة</option>
                {packs.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.service} · متبقي {num(remaining(x))} {x.unit}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {!b && (
            <Field label="الخدمة" full>
              <input
                name="service"
                defaultValue={o.service || (portal ? 'زيارة متابعة' : '')}
                required
                readOnly={editing}
                placeholder="كشف أو متابعة أو خدمة أخرى"
              />
            </Field>
          )}
          <Field label="الطبيب">
            <select
              value={doctor}
              onChange={(e) => {
                setDr(e.target.value)
                setTime('')
              }}
            >
              {c.doctors.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field label="تاريخ الزيارة">
            <input
              type="date"
              min={today}
              max={b?.expiry || shift(today, 730)}
              required
              value={day}
              onChange={(e) => {
                setTime('')
                setDay(e.target.value)
              }}
            />
          </Field>
          <div className="span">
            <div className="slot-head">
              المواعيد المتاحة <small>بتوقيت القاهرة</small>
            </div>
            <div className="slots">
              {possible.map((t) => (
                <label key={t} className={time === t ? 'chosen' : ''}>
                  <input
                    required
                    name="slot"
                    type="radio"
                    value={t}
                    checked={time === t}
                    onChange={() => setTime(t)}
                  />
                  {timeText(t)}
                </label>
              ))}
            </div>
            {!possible.length && <small>لا توجد مواعيد متاحة. اختر يومًا آخر.</small>}
          </div>
        </Form>
      ) : (
        <Blank text="أضف المريض قبل حجز أول موعد">
          {role !== 'doctor' && (
            <button className="primary" onClick={() => show({ type: 'patient' })}>
              إضافة مريض
            </button>
          )}
        </Blank>
      ),
      true,
      editing ? { type: 'visit', id: o.id } : o.pid ? file(o.pid) : undefined,
    )
  }
  if (type === 'success')
    return opened(
      'تم الحجز',
      <>
        <div className="note">
          <CircleCheck size={20} />
          اتسجل موعدك يوم {fmt(o.day!)} الساعة {timeText(o.time!)} في جدول العيادة.
        </div>
        <button className="primary block" onClick={close}>
          تم
        </button>
      </>,
    )

  return null
}
