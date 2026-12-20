import { Office } from './application/office'
import type { Identity, Clock, Dependencies } from './application/ports'
import { D1Workspace } from './adapters/d1'
import { R2Photos } from './adapters/r2'
import { demoBilling, previewOutbox } from './adapters/demo'
import { clock } from './clinic'
export function openOffice(
  db: D1Database,
  user: Identity,
  at: Clock = clock(),
  bucket?: R2Bucket,
  overrides: Partial<Dependencies> = {},
) {
  const storage = new D1Workspace(db, user, at)
  return new Office(
    {
      directory: storage,
      writer: storage,
      records: storage,
      photos: new R2Photos(bucket),
      notifications: previewOutbox,
      subscriptions: demoBilling,
      ...overrides,
    },
    user,
    at,
  )
}
