import { sqliteTable, text, integer, primaryKey, index } from 'drizzle-orm/sqlite-core'

export const workspaces = sqliteTable('workspaces', {
  owner: text().primaryKey(),
  created: text().notNull(),
})
export const clinics = sqliteTable(
  'clinics',
  {
    id: text().primaryKey(),
    owner: text()
      .notNull()
      .references(() => workspaces.owner),
    profile: text().notNull(),
    version: integer().notNull().default(0),
  },
  (t) => [index('clinic_owner').on(t.owner)],
)
export const seats = sqliteTable(
  'seats',
  {
    clinic: text()
      .notNull()
      .references(() => clinics.id),
    address: text().notNull(),
    role: text().notNull(),
    display: text().notNull(),
    uid: text(),
  },
  (t) => [primaryKey({ columns: [t.clinic, t.address] }), index('seat_lookup').on(t.address)],
)
// One independently addressable, tenant-scoped document per entity. Medical notes
// and file keys have separate kinds so restricted roles never fetch those rows.
export const records = sqliteTable(
  'records',
  {
    clinic: text()
      .notNull()
      .references(() => clinics.id),
    kind: text().notNull(),
    id: text().notNull(),
    payload: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.clinic, t.kind, t.id] })],
)
// A unique (clinic,version) insertion in the same D1 batch provides optimistic locking.
export const changes = sqliteTable(
  'changes',
  {
    clinic: text()
      .notNull()
      .references(() => clinics.id),
    version: integer().notNull(),
    actor: text().notNull(),
    role: text().notNull(),
    action: text().notNull(),
    stamp: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.clinic, t.version] })],
)
