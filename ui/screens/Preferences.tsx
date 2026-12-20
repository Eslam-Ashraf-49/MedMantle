'use client'
import { type Role, roles } from '@/lib/clinic'
import { type Ctx } from '@/ui/types'
import { Blank, Field, Panel, Heading, Form } from '@/ui/common'
export function Preferences(ctx: Ctx) {
  const { c, s } = ctx
  return (
    <>
      <Heading title="إعدادات العيادة" subtitle={c.name} />
      <Panel title="البيانات الأساسية">
        <div className="pad">
          <Form busy={ctx.busy} submit="حفظ التعديلات" on={(a) => ctx.save({ ...a, op: 'settings' })}>
            <Field label="اسم العيادة">
              <input required name="name" defaultValue={c.name} />
            </Field>
            <Field label="التخصص">
              <input required name="specialty" defaultValue={c.specialty} />
            </Field>
            <Field label="العنوان" full>
              <input required name="location" defaultValue={c.location} />
            </Field>
            <Field label="أسماء أطباء الحجز، كل اسم في سطر" full>
              <textarea required name="doctors" rows={4} defaultValue={c.doctors.join('\n')} />
            </Field>
          </Form>
        </div>
      </Panel>
      <Panel title="سجل آخر التغييرات">
        {s.changes.map((x, i) => (
          <div className="entry" key={i}>
            <b>{x.action}</b>
            <small>
              {roles[x.role as Role]} · <bdi>{x.stamp}</bdi>
            </small>
          </div>
        ))}
        {s.changes.length === 0 && <Blank text="لا توجد تعديلات بعد" />}
      </Panel>
    </>
  )
}
