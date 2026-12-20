'use client'
import { useState } from 'react'
import { Repeat2 } from 'lucide-react'
import { type Plan, plans, fmt, money, subStatus } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Badge, Field, Form } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function SubscriptionsDialog(ctx: ModalProps) {
  const { pop: o, s, show, save, busy, today } = ctx
  const { opened } = useFrame(ctx)
  const type = o.type
  const sub = s.list.find((x) => x.id === o.id)
  const [plan, setPlan] = useState<Plan>(sub?.plan || 'بداية'),
    [rate, setRate] = useState<number | string>(sub?.rate || plans['بداية'])
  const plansUI = (
    <>
      <Field label="الخطة">
        <select
          value={plan}
          onChange={(e) => {
            const z = e.target.value as Plan
            setPlan(z)
            setRate(plans[z])
          }}
        >
          {Object.keys(plans).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </Field>
      <Field label="السعر الشهري (جنيه)">
        <input
          type="number"
          required
          min={1}
          step=".01"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
        />
      </Field>
    </>
  )
  if (type === 'newClinic')
    return opened(
      'إضافة عيادة',
      <Form
        busy={busy}
        submit="إنشاء العيادة وفتحها"
        on={(a) => save({ ...a, op: 'create', plan, rate }, { enter: true })}
      >
        <div className="note span">
          تبدأ بتجربة مدتها 14 يومًا ومساحة خالية من بيانات العيادات الأخرى.
        </div>
        <Field label="اسم العيادة">
          <input name="name" placeholder="اسم المركز أو العيادة" required minLength={2} />
        </Field>
        <Field label="التخصص">
          <input name="specialty" placeholder="مثال، علاج طبيعي" required />
        </Field>
        <Field label="الموقع">
          <input name="location" required placeholder="المدينة أو الحي" />
        </Field>
        <Field label="اسم الطبيب">
          <input name="doctor" required minLength={2} />
        </Field>
        {plansUI}
      </Form>,
    )
  if (type === 'sub' && sub) {
    return opened(
      'اشتراك ' + sub.name,
      <>
        <div className="flex between">
          <Badge text={subStatus(sub, today)} />
          <b>
            {sub.trial ? 'انتهاء التجربة' : 'التجديد'} · {fmt(sub.due, true)}
          </b>
        </div>
        <Form
          busy={busy}
          on={() => save({ op: 'plan', plan, rate }, { target: sub })}
          submit="حفظ الخطة والسعر"
        >
          {plansUI}
        </Form>
        <div className="divider" />
        <p>سجّل تحصيل شهر بقيمة {money(sub.rate)} حسب الخطة المحفوظة. ده تسجيل تجريبي ومش هيخصم فلوس.</p>
        <div className="btn-row">
          <button
            disabled={busy}
            className="secondary"
            onClick={() => save({ op: 'renew' }, { target: sub })}
          >
            <Repeat2 />
            تسجيل شهر مدفوع
          </button>
          <button
            disabled={busy}
            className={sub.paused ? 'secondary' : 'danger'}
            onClick={() => show({ type: 'pause', id: o.id })}
          >
            {sub.paused ? 'استئناف' : 'إيقاف مؤقت'}
          </button>
        </div>
      </>,
    )
  }
  if (type === 'pause' && sub)
    return opened(
      'تأكيد تغيير الاشتراك',
      <>
        <p>
          {sub.paused
            ? 'استئناف اشتراك ' + sub.name + '؟'
            : 'هيتوقف الوصول لمساحة ' + sub.name + ' لحد ما تستأنف الاشتراك. البيانات هتفضل محفوظة.'}
        </p>
        <button
          disabled={busy}
          className="primary block"
          onClick={() => save({ op: 'pause' }, { target: sub })}
        >
          تأكيد
        </button>
      </>,
      false,
      { type: 'sub', id: o.id },
    )

  return null
}
