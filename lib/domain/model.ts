export type Role = 'manager' | 'doctor' | 'desk'
export const roles: Record<Role, string> = { manager: 'مدير العيادة', doctor: 'طبيب', desk: 'استقبال' }
export const plans = { بداية: 590, احترافية: 990, مراكز: 1690 }
export type Plan = keyof typeof plans
export type Profile = {
  id: string
  name: string
  specialty: string
  location: string
  plan: Plan
  rate: number
  paused: boolean
  due: string
  trial: boolean
  doctors: string[]
  created: string
  history: { day: string; price: number; plan: Plan; reference?: string }[]
}
export type Access = Profile & { role: Role; owner: boolean; v: number }
export type Patient = { id: string; name: string; phone: string; consent: boolean; since: string }
export type Pack = {
  id: string
  pid: string
  service: string
  unit: 'جلسة' | 'نبضة' | 'زيارة'
  qty: number
  used: number
  price: number
  expiry: string
  interval: number
  last: string
  start: string
}
export type Status = 'booked' | 'confirmed' | 'arrived' | 'done' | 'missed' | 'cancel'
export const statusText: Record<Status, string> = {
  booked: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  arrived: 'في الانتظار',
  done: 'مكتمل',
  missed: 'لم يحضر',
  cancel: 'ملغي',
}
export type Visit = {
  id: string
  pid: string
  pack: string
  service: string
  doctor: string
  day: string
  time: string
  status: Status
  units: number
  via?: string
}
export type Payment = {
  id: string
  pid: string
  pack: string
  amount: number
  method: string
  day: string
}
export type Note = {
  id: string
  pid: string
  visit: string
  day: string
  history: string
  plan: string
  rx: string
  tips: string
}
export type Photo = { id: string; pid: string; day: string; title: string }
export type Msg = { id: string; pid: string; day: string; event: string; type: string; body: string }
export type Data = {
  patients: Patient[]
  packs: Pack[]
  visits: Visit[]
  payments: Payment[]
  notes: Note[]
  photos: Photo[]
  messages: Msg[]
}
export type Seat = { display: string; address: string; role: Role }
export type Change = { role: string; action: string; stamp: string }
export type Snapshot = {
  today: string
  now: string
  list: Access[]
  id: string
  role: Role
  v: number
  records: Data
  seats: Seat[]
  changes: Change[]
}
export type Action = { op: string; [key: string]: unknown }
export const empty = (): Data => ({
  patients: [],
  packs: [],
  visits: [],
  payments: [],
  notes: [],
  photos: [],
  messages: [],
})
export const uid = () => crypto.randomUUID()
export class Problem extends Error {
  code: number
  constructor(message: string, code = 400) {
    super(message)
    this.code = code
  }
}
export function check(val: unknown, msg = 'راجع البيانات المدخلة', code = 400): asserts val {
  if (!val) throw new Problem(msg, code)
}
export const canWrite = (role: Role, op: string) =>
  role === 'manager' ||
  (role === 'doctor'
    ? ['visit', 'status', 'reschedule', 'note', 'photo', 'portal'].includes(op)
    : ['patient', 'visit', 'status', 'reschedule', 'pack', 'payment', 'message', 'portal'].includes(op))
