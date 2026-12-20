'use client'
import { useState } from 'react'
import { shift } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Field, Form } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function PackageDialog(ctx: ModalProps) {
  const { pop: o, save, busy, r, today } = ctx
  const { opened, file } = useFrame(ctx)
  const type = o.type
  const [pid, setPid] = useState<string>(o.pid || '')
  const pick = (
    <Field label="المريض" full>
      <select
        required
        value={pid}
        onChange={(e) => {
          setPid(e.target.value)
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
  const method = (
    <Field label="طريقة الدفع">
      <select name="method">
        <option>نقدي</option>
        <option>بطاقة</option>
        <option>إنستاباي</option>
        <option>محفظة إلكترونية</option>
      </select>
    </Field>
  )
  if (type === 'pack') {
    const b = r.packs.find((x) => x.id === o.renew)
    return opened(
      b ? 'تجديد الباقة' : 'باقة جديدة',
      <Form
        busy={busy}
        submit="حفظ الباقة"
        on={(a) => save({ ...a, op: 'pack', pid }, { after: file(pid) })}
      >
        {pick}
        <Field label="الخدمة" full>
          <input required name="service" defaultValue={b?.service} placeholder="مثال، علاج طبيعي" />
        </Field>
        <Field label="نوع الرصيد">
          <select name="unit" defaultValue={b?.unit}>
            <option>جلسة</option>
            <option>زيارة</option>
            <option>نبضة</option>
          </select>
        </Field>
        <Field label="عدد الوحدات">
          <input type="number" min="1" max="1000000" name="qty" required defaultValue={b?.qty || 6} />
        </Field>
        <Field label="تاريخ الانتهاء">
          <input type="date" name="expiry" required min={today} defaultValue={shift(today, 180)} />
        </Field>
        <Field label="مدة المتابعة بالأيام">
          <input
            type="number"
            required
            min="1"
            max="365"
            name="interval"
            defaultValue={b?.interval || 14}
          />
        </Field>
        <Field label="سعر الباقة بالجنيه">
          <input type="number" name="price" min="0" step=".01" required defaultValue={b?.price} />
        </Field>
        <Field label="المدفوع الآن">
          <input type="number" name="paid" step=".01" min="0" required defaultValue="0" />
        </Field>
        {method}
        {b && <small className="span">تنشئ باقة جديدة مع الاحتفاظ برصيد وسجل الباقة السابقة.</small>}
      </Form>,
      false,
      pid ? file(pid) : undefined,
    )
  }

  return null
}
