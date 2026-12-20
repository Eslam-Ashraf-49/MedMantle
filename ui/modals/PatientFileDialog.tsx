'use client'
import { useState } from 'react'
import { Plus, ChevronLeft, CalendarPlus, Camera, PenLine, ImagePlus, Globe } from 'lucide-react'
import { statusText, fmt, timeText } from '@/lib/clinic'
import { type ModalProps } from '@/ui/types'
import { sortTime, Avatar, Blank, Badge, Tabs } from '@/ui/common'
import { addr } from '@/ui/api'
import { BundleList } from '@/ui/widgets/BundleList'
import { useFrame } from '@/ui/modals/frame'
export function PatientFileDialog(ctx: ModalProps) {
  const { pop: o, show, c, role, r, patient } = ctx
  const { opened } = useFrame(ctx)
  const type = o.type
  const pid = o.pid || ''
  const [tab, select] = useState(o.tab || 'الباقات')
  const p = patient(pid)
  if (type === 'file' && p) {
    const packs = r.packs.filter((x) => x.pid === pid),
      visits = r.visits.filter((x) => x.pid === pid).sort((a, b) => sortTime(b, a)),
      notes = r.notes.filter((x) => x.pid === pid),
      photos = r.photos.filter((x) => x.pid === pid)
    return opened(
      'ملف المريض',
      <>
        <div className="id-line">
          <Avatar s={p.name} />
          <div className="stack">
            <h2>{p.name}</h2>
            <small dir="ltr">{p.phone}</small>
          </div>
          {role !== 'doctor' && (
            <button
              className="icon"
              aria-label="تعديل بيانات المريض"
              onClick={() => show({ type: 'patient', pid })}
            >
              <PenLine size={18} />
            </button>
          )}
        </div>
        <div className="btn-row">
          <button className="primary" onClick={() => show({ type: 'book', pid })}>
            <CalendarPlus />
            حجز موعد
          </button>
          {role !== 'doctor' && (
            <button className="secondary" onClick={() => show({ type: 'pack', pid })}>
              <Plus />
              باقة
            </button>
          )}
          <button className="secondary" onClick={() => show({ type: 'portal', pid })}>
            <Globe />
            تجربة الحجز الذاتي
          </button>
        </div>
        <Tabs
          items={
            role === 'desk'
              ? ['الباقات', 'الزيارات']
              : ['الباقات', 'الزيارات', 'الملف الطبي', 'صور قبل وبعد']
          }
          at={tab}
          set={select}
        />
        {tab === 'الباقات' ? (
          <BundleList ctx={ctx} list={packs} withName={false} />
        ) : tab === 'الزيارات' ? (
          <>
            {visits.map((v) => (
              <button
                className="payment"
                key={v.id}
                onClick={() => show({ type: 'visit', id: v.id, from: 'file' })}
              >
                <span className="stack">
                  <b>{v.service}</b>
                  <small>
                    {fmt(v.day)} · {timeText(v.time)} · {v.doctor}
                  </small>
                </span>
                <Badge text={statusText[v.status]} />
                <ChevronLeft size={18} />
              </button>
            ))}
            {!visits.length && <Blank text="لا توجد زيارات مسجلة" />}
          </>
        ) : tab === 'الملف الطبي' ? (
          <>
            <button className="secondary compact" onClick={() => show({ type: 'note', pid })}>
              <Plus />
              إضافة سجل طبي
            </button>
            {notes.map((n) => (
              <div key={n.id} className="entry note-entry">
                <b>
                  {fmt(n.day, true)}
                  {n.visit && ' · ' + r.visits.find((v) => v.id === n.visit)?.service}
                </b>
                {[
                  ['التاريخ الطبي', n.history],
                  ['الخطة العلاجية', n.plan],
                  ['الروشتة', n.rx],
                  ['التعليمات', n.tips],
                ].map(
                  ([k, v]) =>
                    v && (
                      <p key={k}>
                        <strong>{k}</strong>
                        {v}
                      </p>
                    ),
                )}
              </div>
            ))}
            {!notes.length && <Blank text="لم تُضَف ملاحظات طبية بعد" />}
          </>
        ) : (
          <>
            <button className="secondary compact" onClick={() => show({ type: 'photo', pid })}>
              <ImagePlus />
              إضافة صورة
            </button>
            <div className="photos">
              {['قبل', 'بعد'].map((t) => (
                <div key={t}>
                  <h3>{t}</h3>
                  {photos
                    .filter((x) => x.title === t)
                    .map((x) => (
                      <figure key={x.id}>
                        <img alt={t} src={addr(c.id, role) + '&image=' + x.id} />
                        <figcaption>{fmt(x.day)}</figcaption>
                      </figure>
                    ))}
                  {!photos.some((x) => x.title === t) && (
                    <div className="placeholder">
                      <Camera />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </>,
      true,
    )
  }

  return null
}
