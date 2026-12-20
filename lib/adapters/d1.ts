import {
  type Access,
  type Data,
  type Profile,
  type Role,
  type Seat,
  type Change,
  Problem,
  empty,
} from '../clinic'
import type {
  ClinicDirectory,
  ClinicRecords,
  UnitOfWork,
  Mutation,
  Identity,
  Clock,
} from '../application/ports'
import { sample } from '../sample'
type Kind = keyof Data
export const recordTypes = Object.keys(empty()) as Kind[]
type Row = { id: string; owner: string; profile: string; version: number; member: string | null }
type Unit = { kind: string; id: string; payload: string }
const key = (x: Unit) => x.kind + '/' + x.id
function serialize(r: Data) {
  const out: Unit[] = []
  for (const kind of recordTypes)
    for (const x of r[kind]) out.push({ kind, id: x.id, payload: JSON.stringify(x) })
  return out
}
export function allowedKinds(role: Role) {
  return recordTypes.filter(
    (k) =>
      role === 'manager' ||
      (role === 'doctor' && k !== 'payments' && k !== 'messages') ||
      (role === 'desk' && k !== 'notes' && k !== 'photos'),
  )
}
export class D1Workspace implements ClinicDirectory, ClinicRecords, UnitOfWork {
  constructor(
    private db: D1Database,
    private me: Identity,
    private at: Clock,
  ) {}
  q(sql: string, ...args: (string | number | null)[]) {
    return this.db.prepare(sql).bind(...args)
  }
  records(id: string, rows: Unit[]) {
    const sql =
      "INSERT INTO records(clinic,kind,id,payload) SELECT ?,json_extract(value,'$.kind'),json_extract(value,'$.id'),json_extract(value,'$.payload') FROM json_each(?) WHERE 1 ON CONFLICT(clinic,kind,id) DO UPDATE SET payload=excluded.payload"
    const list = []
    let buf: Unit[] = [],
      bytes = 0
    for (const row of rows) {
      if (bytes > 30000) {
        list.push(this.q(sql, id, JSON.stringify(buf)))
        buf = []
        bytes = 0
      }
      buf.push(row)
      bytes += JSON.stringify(row).length
    }
    if (buf.length) list.push(this.q(sql, id, JSON.stringify(buf)))
    return list
  }
  newClinic(c: Profile) {
    return this.q(
      'INSERT INTO clinics(id,owner,profile) VALUES(?,?,?)',
      c.id,
      this.me.userId,
      JSON.stringify(c),
    )
  }
  async start() {
    const owner = this.me.userId
    const existing = await this.q('SELECT 1 FROM workspaces WHERE owner=?', owner).first()
    if (existing) return
    const set = [this.q('INSERT INTO workspaces(owner,created) VALUES(?,?)', owner, this.at.today)]
    for (const alt of [false, true]) {
      const { c, r } = sample(this.at.today, alt)
      set.push(this.newClinic(c), ...this.records(c.id, serialize(r)))
    }
    try {
      await this.db.batch(set)
    } catch (e) {
      if (!(await this.q('SELECT 1 FROM workspaces WHERE owner=?', owner).first())) throw e
    }
  }
  async grants(): Promise<Access[]> {
    const { results } = await this.q(
      'SELECT c.*,s.role AS member FROM clinics AS c LEFT JOIN seats AS s ON s.clinic=c.id AND s.address=? AND (s.uid IS NULL OR s.uid=?) WHERE c.owner=? OR s.role IS NOT NULL ORDER BY c.rowid',
      this.me.email.toLowerCase(),
      this.me.userId,
      this.me.userId,
    ).all<Row>()
    return results.map((x) => {
      const owner = x.owner === this.me.userId,
        c = JSON.parse(x.profile) as Profile

      return { ...c, owner, role: owner ? 'manager' : (x.member as Role), v: x.version }
    })
  }
  async read(id: string, role: Role) {
    const kinds = allowedKinds(role)
    const rows = await this.q(
      'SELECT kind,payload FROM records WHERE clinic=? AND kind IN (' +
        kinds.map(() => '?').join(',') +
        ') ORDER BY rowid DESC',
      id,
      ...kinds,
    ).all<{ kind: Kind; payload: string }>()
    const r = empty()
    for (const item of rows.results) r[item.kind].push(JSON.parse(item.payload))
    return r
  }

  async create(c: Profile) {
    await this.newClinic(c).run()
  }
  async staff(id: string) {
    return (
      await this.q(
        'SELECT address,display,role FROM seats WHERE clinic=? ORDER BY rowid DESC',
        id,
      ).all<Seat>()
    ).results
  }
  async audit(id: string) {
    return (
      await this.q(
        'SELECT role,action,stamp FROM changes WHERE clinic=? ORDER BY version DESC LIMIT 35',
        id,
      ).all<Change>()
    ).results
  }
  async hasPhoto(id: string, file: string) {
    return !!(await this.q(
      'SELECT 1 FROM records WHERE clinic=? AND kind=? AND id=?',
      id,
      'photos',
      file,
    ).first())
  }
  async commit({ clinic: id, version: v, role, label, profile: c, seat, diff }: Mutation) {
    const queries: D1PreparedStatement[] = []
    if (seat) {
      const s = seat.value
      if (!seat.remove) {
        queries.push(
          this.q(
            'INSERT INTO seats(clinic,address,role,display) VALUES(?,?,?,?) ON CONFLICT(clinic,address) DO UPDATE SET display=excluded.display,role=excluded.role',
            id,
            s.address,
            s.role,
            s.display,
          ),
        )
      } else {
        queries.push(this.q('DELETE FROM seats WHERE clinic=? AND address=?', id, s.address))
      }
    }
    if (diff) {
      const before = new Map(serialize(diff.before).map((x) => [key(x), x.payload]))
      const changed = serialize(diff.after).filter((x) => before.get(key(x)) !== x.payload)
      queries.push(...this.records(id, changed))
    }
    queries.unshift(
      this.q(
        'INSERT INTO changes(clinic,version,actor,role,action,stamp) VALUES(?,?,?,?,?,?)',
        id,
        v + 1,
        this.me.userId,
        role,
        label,
        this.at.today + ' ' + this.at.now,
      ),
    )
    queries.push(
      c
        ? this.q(
            'UPDATE clinics SET version=version+1,profile=? WHERE id=? AND version=?',
            JSON.stringify(c),
            id,
            v,
          )
        : this.q('UPDATE clinics SET version=version+1 WHERE id=? AND version=?', id, v),
    )
    try {
      await this.db.batch(queries)
    } catch (e) {
      if (String(e).includes('UNIQUE')) {
        throw new Problem('تغيّرت البيانات في نافذة أخرى. راجع آخر تحديث.', 409)
      }
      throw e
    }
  }
}
