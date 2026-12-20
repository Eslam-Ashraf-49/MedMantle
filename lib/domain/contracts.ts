import type { Role, Profile, Action, Data } from '../clinic'
import type { NotificationQueue, Clock } from '../application/ports'
export type Context = Clock & { r: Data; c: Profile; role: Role; a: Action; queue: NotificationQueue }
export type Handler = (ctx: Context) => string
