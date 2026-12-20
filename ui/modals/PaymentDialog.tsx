'use client'
import { useState } from 'react'
import { money, unpaid } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { Blank, Field, Form } from '@/ui/common'
import { useFrame } from '@/ui/modals/frame'
export function PaymentDialog(ctx: ModalProps) {
  const { pop: o, save, busy, r, patient } = ctx
  const { opened } = useFrame(ctx)
  const type = o.type

  const [amount, setAmount] = useState(''),
    [choice, setChoice] = useState('')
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
  if (type === 'pay') {
    const all = r.packs.filter((b) => unpaid(r, b) > 0),
      b = all.find((x) => x.id === (choice || o.id))
    return opened(
      'تسجيل دفعة',
      all.length ? (
        <Form
          busy={busy}
          submit="تسجيل الدفعة"
          on={(a) => b && save({ ...a, op: 'payment', pack: b.id, pid: b.pid })}
        >
          <Field label="المريض والباقة" full>
            <select
              required
              value={choice || o.id || ''}
              onChange={(e) => {
                setChoice(e.target.value)
                setAmount('')
              }}
            >
              <option value="">اختر من المبالغ المستحقة</option>
              {all.map((x) => (
                <option key={x.id} value={x.id}>
                  {patient(x.pid).name} · {x.service} · {money(unpaid(r, x))}
                </option>
              ))}
            </select>
          </Field>
          <Field label="المبلغ بالجنيه">
            <input
              type="number"
              name="amount"
              min=".01"
              max={b ? unpaid(r, b) : undefined}
              step=".01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          {method}
          {b && (
            <button type="button" className="link span" onClick={() => setAmount(String(unpaid(r, b)))}>
              سداد المتبقي بالكامل · {money(unpaid(r, b))}
            </button>
          )}
        </Form>
      ) : (
        <Blank text="لا توجد باقات عليها مستحقات" />
      ),
    )
  }

  return null
}
