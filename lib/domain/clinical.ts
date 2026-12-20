import { uid, check } from '../clinic'
import { clean, one } from './validation'
import type { Handler } from './contracts'
export const addNote: Handler = ({ r, a, today, queue }) => {
  const p = one(r.patients, a.pid)
  if (a.visit) {
    const v = one(r.visits, a.visit)
    check(v.pid === p.id && v.status === 'done', 'اختر زيارة مكتملة')
  }
  const note = {
    id: uid(),
    day: today,
    pid: p.id,
    visit: clean(a.visit || '', 80, 0),
    history: clean(a.history || '', 2500, 0),
    rx: clean(a.rx || '', 2500, 0),
    tips: clean(a.tips || '', 2500, 0),
    plan: clean(a.plan || '', 2500, 0),
  }
  check(note.history || note.rx || note.tips || note.plan, 'أضف بيانات للملف أولًا')
  r.notes.unshift(note)
  if (p.consent && (note.rx || note.plan || note.tips))
    queue.stage(r.messages, {
      pid: p.id,
      day: today,
      event: 'note-' + note.id,
      type: 'ملخص الزيارة',
      body: 'أهلًا ' + p.name.split(' ')[0] + '، ملخص زيارتك متاح داخل ملفك الخاص بعد التحقق من هويتك.',
    })
  return 'حفظ الملاحظات الطبية'
}
export const addPhoto: Handler = ({ r, a, today }) => {
  const p = one(r.patients, a.pid)
  check(a.title === 'قبل' || a.title === 'بعد')
  r.photos.unshift({ id: uid(), day: today, pid: p.id, title: a.title })
  return 'إضافة صورة للملف'
}
