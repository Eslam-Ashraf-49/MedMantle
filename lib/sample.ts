import { type Profile, type Pack, type Status, empty, uid, shift, slots } from './clinic'
export function sample(today: string, alt = false) {
  const c: Profile = {
    id: uid(),
    name: alt ? 'مركز خطوة' : 'عيادات نُور',
    location: alt ? 'المعادي، القاهرة' : 'مصر الجديدة، القاهرة',
    specialty: alt ? 'علاج طبيعي' : 'جلدية وتجميل',
    doctors: alt ? ['د. رامي نبيل', 'د. ريم طارق'] : ['د. مريم علي', 'د. عمر نبيل', 'د. سلمى عادل'],
    plan: alt ? 'بداية' : 'احترافية',
    rate: alt ? 590 : 990,
    paused: false,
    due: shift(today, alt ? 6 : 21),
    trial: alt,
    created: shift(today, alt ? -8 : -69),
    history: alt ? [] : [{ day: shift(today, -9), price: 990, plan: 'احترافية' }],
  }
  const r = empty()
  const names = alt
    ? [
        'أحمد طارق',
        'هالة سمير',
        'نور عادل',
        'هاجر مصطفى',
        'محمد يحيى',
        'فادي مراد',
        'رنا إبراهيم',
        'شادي أمين',
      ]
    : [
        'سارة أحمد',
        'كريم حسن',
        'ياسمين علي',
        'أحمد سمير',
        'ليلى محمود',
        'عمر خالد',
        'هنا مصطفى',
        'حازم علي',
        'دينا شريف',
        'محمد عادل',
        'ملك نادر',
        'نورا أشرف',
        'آية محمود',
        'محمود عاطف',
        'ريم عادل',
        'خالد عمار',
        'سلمى طارق',
        'شادي هشام',
        'فرح سعيد',
        'عمرو هاني',
        'سلمى فاروق',
        'أحمد زكي',
        'نادية محمد',
        'وليد حسين',
      ]
  const services = alt
    ? ['علاج طبيعي', 'تأهيل حركي', 'تقييم حركة']
    : [
        'ليزر',
        'كشف جلدية',
        'تنظيف بشرة',
        'متابعة دورية',
        'عناية بالبشرة',
        'ليزر بالنبضات',
        'تجميل',
        'متابعة تغذية',
      ]
  const paid = [
    1200, 450, 950, 500, 700, 1000, 600, 800, 910, 1250, 450, 1000, 1600, 800, 1500, 1250, 600, 600, 960,
    450, 1300, 2250, 900, 500,
  ]
  const days = [
    0, 0, -2, -6, -3, -4, -1, 0, -5, -3, -6, -3, -2, -1, -5, 0, -4, -1, -2, -2, -3, -5, -1, 0,
  ]
  const late = [12, 15, 16, 17, 19, 20]
  for (let i = 0; i < names.length; i++) {
    const id = uid(),
      service = services[i % services.length],
      pulse = !alt && i === 5
    r.patients.push({
      id,
      name: names[i],
      phone: '0000' + (alt ? '2' : '1') + String(410000 + i),
      consent: i !== 19 && i !== 7,
      since: shift(today, i < 3 ? -i : -22 - i),
    })
    const total = pulse ? 6000 : i % 3 === 0 ? 6 : i % 3 === 1 ? 4 : 8,
      used = pulse ? 2000 : late.includes(i) ? (i === 16 || i === 20 ? total - 1 : 3) : i < 3 ? 0 : 2
    const pack: Pack = {
      id: uid(),
      pid: id,
      service,
      qty: total,
      used,
      interval: 14,
      unit: pulse ? 'نبضة' : i % 3 === 1 ? 'زيارة' : 'جلسة',
      start: shift(today, i < 3 ? -i : -22 - i),
      last: shift(today, late.includes(i) && i !== 16 && i !== 20 ? -17 - (i % 8) : i < 3 ? -i : -5),
      price: paid[i] + (i % 4 === 0 ? 750 : 0),
      expiry: shift(today, 60 - i),
    }
    r.packs.push(pack)
    r.payments.push({
      id: uid(),
      pid: id,
      pack: pack.id,
      amount: paid[i],
      day: shift(today, days[i]),
      method: ['نقدي', 'بطاقة', 'إنستاباي'][i % 3],
    })
    if (i < (alt ? 5 : 12))
      r.visits.push({
        id: uid(),
        pid: id,
        day: today,
        time: slots[[2, 3, 4, 6, 7, 8, 9, 10, 12, 14, 15, 17][i]],
        status: (
          [
            'confirmed',
            'arrived',
            'booked',
            'confirmed',
            'confirmed',
            'booked',
            'confirmed',
            'booked',
            'confirmed',
            'confirmed',
            'booked',
            'confirmed',
          ] as Status[]
        )[i],
        doctor: c.doctors[i % c.doctors.length],
        service,
        pack: pack.id,
        units: 0,
      })
  }
  for (let d = -6; d <= 6; d++)
    if (d !== 0) {
      for (let i = 0; i < (alt ? 2 : [5, 7, 4, 9, 8, 7, 0, 5, 8, 3, 7, 4, 6][d + 6]); i++) {
        const k = (i * 5 + Math.abs(d) * 2) % r.patients.length
        if (d < 0 && r.patients[k].since > shift(today, d)) continue
        r.visits.push({
          id: uid(),
          pid: r.patients[k].id,
          day: shift(today, d),
          time: slots[i * 2 + 1],
          status: d < 0 ? 'done' : i % 3 ? 'confirmed' : 'booked',
          doctor: c.doctors[k % c.doctors.length],
          service: services[k % services.length],
          pack: '',
          units: 0,
        })
      }
    }
  r.notes.push({
    id: uid(),
    pid: r.patients[0].id,
    day: today,
    visit: '',
    plan: 'متابعة دورية حسب موعد العيادة.',
    tips: 'تواصل مع الاستقبال لتعديل موعدك عند الحاجة.',
    history: 'ملف تجريبي لا يحتوي على معلومات طبية حقيقية.',
    rx: '',
  })
  return { c, r }
}
