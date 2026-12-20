'use client'
import { fmt } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Field, Form } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function ClinicalDialog(ctx: ModalProps) {
  const { pop: o, save, busy, r } = ctx
  const { opened, file } = useFrame(ctx)
  const type = o.type
  const pid = o.pid || ''
  if (type === 'note')
    return opened(
      'تسجيل ملاحظات الطبيب',
      <Form
        busy={busy}
        submit="حفظ السجل"
        on={(a) => save({ ...a, pid, op: 'note' }, { after: { ...file(pid), tab: 'الملف الطبي' } })}
      >
        <Field label="الزيارة المرتبطة" full>
          <select name="visit" defaultValue={o.visit || ''}>
            <option value="">ملاحظة عامة</option>
            {r.visits
              .filter((v) => v.pid === pid && v.status === 'done')
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {fmt(v.day)} · {v.service}
                </option>
              ))}
          </select>
        </Field>
        {Object.entries({
          history: 'التاريخ الطبي',
          plan: 'الخطة العلاجية',
          rx: 'الروشتة',
          tips: 'التعليمات',
        }).map(([k, v]) => (
          <Field key={k} label={v}>
            <textarea name={k} rows={3} maxLength={2500} />
          </Field>
        ))}
        <small className="span">المحتوى يكتبه الطبيب ويظل داخل الملف. لن تُرسل أي تفاصيل طبية.</small>
      </Form>,
      true,
      file(pid),
    )
  if (type === 'photo')
    return opened(
      'إضافة صورة',
      <Form
        busy={busy}
        submit="حفظ الصورة"
        on={(a, f) =>
          save(
            { op: 'photo', pid, title: a.title },
            { file: f.get('file') as File, after: { ...file(pid), tab: 'صور قبل وبعد' } },
          )
        }
      >
        <div className="note span">صور اختبار فقط. بحد أقصى 3 ميجابايت للصورة.</div>
        <Field label="نوع الصورة" full>
          <select name="title">
            <option>قبل</option>
            <option>بعد</option>
          </select>
        </Field>
        <Field label="ملف JPG أو PNG" full>
          <input type="file" required name="file" accept="image/jpeg,image/png" />
        </Field>
      </Form>,
      false,
      file(pid),
    )

  return null
}
