'use client'
import { type ModalProps } from '@/ui/types'
import { Field, Form } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function PatientDialog(ctx: ModalProps) {
  const { pop: o, save, busy, patient } = ctx
  const { opened, file } = useFrame(ctx)
  const type = o.type
  const pid = o.pid || ''
  const p = patient(pid)
  if (type === 'patient')
    return opened(
      p ? 'تعديل بيانات المريض' : 'إضافة مريض',
      <Form
        busy={busy}
        submit={p ? 'حفظ التعديلات' : 'حفظ ملف المريض'}
        on={(a) =>
          save({ ...a, pid, op: 'patient', consent: !!a.consent }, { after: p ? file(pid) : null })
        }
      >
        <div className="note span">للتجربة، استخدم بيانات وهمية فقط.</div>
        <Field label="الاسم" full>
          <input
            name="name"
            required
            minLength={2}
            maxLength={70}
            defaultValue={p?.name}
            placeholder="اسم المريض"
          />
        </Field>
        <Field label="رقم الهاتف" full>
          <input
            type="tel"
            name="phone"
            required
            dir="ltr"
            defaultValue={p?.phone}
            placeholder="00000000000"
          />
        </Field>
        <label className="check span">
          <input type="checkbox" name="consent" defaultChecked={p?.consent} />
          المريض وافق على تلقي الرسائل عبر واتساب
        </label>
      </Form>,
      false,
      p ? file(pid) : undefined,
    )

  return null
}
