import type { Access, Data, Role, Profile, Seat, Change, Msg } from '../clinic'
export interface Identity {
  userId: string
  email: string
}
export interface Clock {
  today: string
  now: string
}
export interface ClinicDirectory {
  start(): Promise<void>
  create(profile: Profile): Promise<void>
  grants(): Promise<Access[]>
}
export interface ClinicRecords {
  read(id: string, role: Role): Promise<Data>
  hasPhoto(id: string, key: string): Promise<boolean>
  staff(id: string): Promise<Seat[]>
  audit(id: string): Promise<Change[]>
}
export interface Mutation {
  clinic: string
  version: number
  label: string
  role: Role
  profile?: Profile
  seat?: { value: Seat; remove: boolean }
  diff?: { before: Data; after: Data }
}
export interface UnitOfWork {
  // Commit both the change log and the business data or neither. Conflicts raise 409.
  commit(change: Mutation): Promise<void>
}
export interface PhotoStore {
  put(key: string, file: File): Promise<void>
  remove(key: string): Promise<void>
  get(key: string): Promise<{ body: ReadableStream; contentType: string }>
}
export type Notification = Omit<Msg, 'id'>
// Implementations only stage a message in the current transaction. Never send before commit.
export interface NotificationQueue {
  stage(outbox: Msg[], message: Notification): void
}
export interface Receipt {
  reference: string
  amount: number
}
export interface SubscriptionBilling {
  // Verify an existing receipt. A provider must not charge the customer inside a retryable transaction.
  verify(invoice: {
    clinic: string
    amount: number
    currency: 'EGP'
    reference?: string
  }): Promise<Receipt>
}
export interface Dependencies {
  directory: ClinicDirectory
  records: ClinicRecords
  writer: UnitOfWork
  photos: PhotoStore
  notifications: NotificationQueue
  subscriptions: SubscriptionBilling
}
