'use client'
import { Building2, ShieldCheck, Check, CheckCircle2, UserRound, Info } from 'lucide-react'
import { roles, active, subStatus } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { brand, Badge } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function AccountDialog(ctx: ModalProps) {
  const { pop: o, s, show, choose, go, c, role, today } = ctx
  const { opened, close } = useFrame(ctx)
  const type = o.type
  if (type === 'switch')
    return opened(
      'اختيار مساحة العمل',
      <>
        {s.list.map((x) => (
          <button
            className="option"
            key={x.id}
            onClick={() =>
              active(x, today) ? choose(x.id) : x.owner ? show({ type: 'sub', id: x.id }) : close()
            }
          >
            <span className="square">
              <Building2 size={20} />
            </span>
            <span className="stack">
              <b>{x.name}</b>
              <small>{x.location}</small>
            </span>
            {s.id === x.id ? <CheckCircle2 /> : <Badge text={subStatus(x, today)} />}
          </button>
        ))}
        <button className="option" onClick={() => go('admin')}>
          <ShieldCheck /> إدارة المنصة والاشتراكات
        </button>
      </>,
    )
  if (type === 'role')
    return opened(
      'الحساب وصلاحيات العرض',
      <>
        {c.owner ? (
          <>
            <p>جرّب ما يظهر لكل دور في {c.name}. التغييرات اللي هتسجلها هتتحفظ في نفس مساحة التجربة.</p>
            {Object.entries(roles).map(([k, label]) => (
              <button className="option" key={k} onClick={() => choose(c.id, k)}>
                <UserRound />
                {label}
                {role === k && <Check />}
              </button>
            ))}
          </>
        ) : (
          <p>{roles[role]}</p>
        )}
        <button className="option" onClick={() => show({ type: 'switch' })}>
          <Building2 />
          تبديل العيادة
        </button>
        <button className="option" onClick={() => go('admin')}>
          <ShieldCheck />
          إدارة المنصة
        </button>
        <button className="option" onClick={() => show({ type: 'info' })}>
          <Info />
          عن النسخة التجريبية
        </button>
      </>,
    )
  if (type === 'info')
    return opened(
      'عن تجربة وَصل',
      <div className="explain">
        {brand}
        <p>مساحة خاصة للتجربة. استخدم بيانات وصور وهمية فقط. تظل التغييرات محفوظة بعد إغلاق الصفحة.</p>
        <h3>متى يظهر التذكير؟</h3>
        <p>
          تحسب القائمة المواعيد خلال الـ 24 ساعة القادمة، والجلسات الفائتة، والباقات اللي عَدّت مدة
          المتابعة من غير حجز جديد. يظهر تنبيه التجديد عند آخر جلسة أو اقتراب انتهاء الباقة.
        </p>
        <h3>إيه اللي بيتم تلقائيًا؟</h3>
        <p>
          عند إنهاء الجلسة يُخصم الرصيد وتُسجَّل محاكاة إشعار لو المريض موافق. المتابعات تتحدّث عند فتح الصفحة
          أو تحديثها. مفيش رسائل أو مدفوعات حقيقية، والحجز الذاتي معاينة داخلية.
        </p>
        <button className="secondary block" onClick={() => go('admin')}>
          فتح إدارة المنصة
        </button>
      </div>,
    )

  return null
}
