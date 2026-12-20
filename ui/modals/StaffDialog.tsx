'use client'
import { roles } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Field, Form } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function StaffDialog(ctx: ModalProps) {
  const { pop: o, save, busy } = ctx
  const { opened } = useFrame(ctx)
  const type = o.type
  if (type === 'seat')
    return opened(
      o.x ? 'تعديل الصلاحيات' : 'إضافة موظف',
      <>
        <Form busy={busy} submit="حفظ الصلاحيات" on={(a) => save({ ...a, op: 'seat' })}>
          <Field label="اسم الموظف">
            <input required name="display" defaultValue={o.x?.display} />
          </Field>
          <Field label="الدور">
            <select name="role" defaultValue={o.x?.role || 'desk'}>
              {Object.entries(roles).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field full label="بريد حساب الموظف">
            <input
              type="email"
              dir="ltr"
              readOnly={!!o.x}
              required
              name="address"
              defaultValue={o.x?.address}
            />
          </Field>
          <small className="span">
            لا يُرسل بريد. تظل النسخة خاصة بمالكها، وتطبّق الصلاحية عند إتاحة الموقع للحساب.
          </small>
        </Form>
        {o.x && (
          <button
            disabled={busy}
            className="danger block"
            onClick={() => save({ ...o.x, op: 'unseat' })}
          >
            إلغاء الصلاحيات
          </button>
        )}
      </>,
    )

  return null
}
