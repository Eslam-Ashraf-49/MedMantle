import {
  type Access,
  type Action,
  type Role,
  type Seat,
  type Snapshot,
  type Change,
  check,
  Problem,
  empty,
  active,
  roles,
} from '../clinic'
import { run } from '../domain/commands'
import { changeSub, profile, seatInfo } from '../domain/subscriptions'
import type { Dependencies, Clock, Identity, Mutation } from './ports'
export class Office {
  constructor(
    private deps: Dependencies,
    private me: Identity,
    private at: Clock,
  ) {}
  get today() {
    return this.at.today
  }
  get now() {
    return this.at.now
  }
  async scope(id: string, requested: string, grants?: Access[]) {
    const all = grants ?? (await this.deps.directory.grants()),
      c = all.find((x) => x.id === id)
    check(c, 'ليس لديك وصول إلى العيادة', 403)
    const role = c.owner && Object.hasOwn(roles, requested) ? (requested as Role) : c.role
    return { c, role }
  }
  async get(id = '', as = ''): Promise<Snapshot> {
    await this.deps.directory.start()
    const list = (await this.deps.directory.grants()).map((x) =>
      x.owner ? x : { ...x, rate: 0, history: [] },
    )
    if (!id) id = list.find((c) => active(c, this.today))?.id || 'admin'
    const base = {
      today: this.today,
      now: this.now,
      list,
      id,
      role: 'manager' as Role,
      v: 0,
      records: empty(),
      seats: [] as Seat[],
      changes: [] as Change[],
    }
    if (id === 'admin') return base
    const { c, role } = await this.scope(id, as, list)
    if (!active(c, this.today)) return { ...base, id: 'admin' }
    const records = await this.deps.records.read(id, role)
    if (role === 'doctor') for (const b of records.packs) b.price = 0

    const [seats, changes] =
      role === 'manager'
        ? await Promise.all([this.deps.records.staff(id), this.deps.records.audit(id)])
        : [[], []]
    return { ...base, role, v: c.v, records, seats, changes }
  }
  async act(id: string, as: string, v: number, a: Action, file?: File) {
    check(a && typeof a.op === 'string')
    if (a.op === 'create') {
      const c = profile(a, this.today)
      await this.deps.directory.create(c)
      return { label: 'بدأت تجربة العيادة لمدة 14 يومًا', newId: c.id }
    }
    const { c: access, role } = await this.scope(id, as)
    const { owner, role: originalRole, v: latest, ...c } = access
    check(latest === v, 'تغيّرت البيانات. حدّث الصفحة وتأكد من آخر إجراء.', 409)

    const change: Mutation = { clinic: id, version: v, label: '', role }
    let photoKey = ''
    if (['plan', 'pause', 'renew'].includes(a.op)) {
      check(owner && role === 'manager', 'لصاحب المنصة فقط', 403)
      change.label = await changeSub(c, a, this.today, this.deps.subscriptions)
      change.profile = c
    } else {
      check(active(c, this.today), 'اشتراك العيادة غير نشط', 403)
      if (a.op === 'seat' || a.op === 'unseat') {
        check(role === 'manager', 'للمدير فقط', 403)
        const member = seatInfo(a)
        check(member.address !== this.me.email.toLowerCase(), 'لا يمكن تعديل صلاحيات حسابك هنا')
        change.seat = { value: member, remove: a.op === 'unseat' }
        change.label = change.seat.remove ? 'إلغاء صلاحيات موظف' : 'حفظ صلاحيات موظف'
      } else {
        const before = await this.deps.records.read(id, role)
        const r = structuredClone(before)
        change.label = run({ r, c, role, a, ...this.at, queue: this.deps.notifications })
        change.diff = { before, after: r }
        if (a.op === 'settings') change.profile = c
        if (a.op === 'photo') {
          check(file, 'ارفع صورة')
          photoKey = id + '/' + r.photos[0].id
          await this.deps.photos.put(photoKey, file)
        }
      }
    }
    try {
      await this.deps.writer.commit(change)
    } catch (e) {
      if (photoKey && e instanceof Problem && e.code === 409) await this.deps.photos.remove(photoKey)
      throw e
    }
    return { label: change.label }
  }
  async photo(id: string, as: string, file: string) {
    const { c, role } = await this.scope(id, as)
    check(active(c, this.today) && role !== 'desk', 'غير متاح', 403)
    check(await this.deps.records.hasPhoto(id, file), 'الصورة غير موجودة', 404)
    return this.deps.photos.get(id + '/' + file)
  }
}
