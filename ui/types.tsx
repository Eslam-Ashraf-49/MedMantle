'use client'
import {
  type Seat,
  type Snapshot,
  type Action,
  type Data,
  type Role,
  type Patient,
  type Task,
  type Access,
} from '@/lib/clinic'
export type Screen =
  'home' | 'patients' | 'schedule' | 'packs' | 'messages' | 'finance' | 'settings' | 'admin' | 'team'
export type Popup = {
  type: string
  id?: string
  pid?: string
  pack?: string
  from?: string
  renew?: string
  visit?: string
  x?: Seat
  tab?: string
  day?: string
  service?: string
  time?: string
  doctor?: string
}
export type Show = (p: Popup | null) => void
export type Ctx = {
  s: Snapshot
  c: Access
  r: Data
  role: Role
  today: string
  now: string
  screen: Screen
  go: (x: Screen) => void
  show: Show
  busy: boolean
  save: (
    a: Action,
    opts?: { target?: Access; file?: File; after?: Popup | null; enter?: boolean },
  ) => Promise<void>
  patient: (id: string) => Patient
  jobs: Task[]
  choose: (id: string, as?: string, page?: Screen) => void
}
export type ModalProps = Ctx & { pop: Popup; err: string }
