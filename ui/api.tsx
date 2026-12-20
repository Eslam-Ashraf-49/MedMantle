'use client'
import { type Snapshot, type Action, type Access } from '@/lib/clinic'
export const addr = (id = '', as = '') =>
  '/api/office?clinic=' + encodeURIComponent(id) + '&as=' + encodeURIComponent(as)
export async function loadSnapshot(id: string, as: string) {
  const resp = await fetch(addr(id, as), { cache: 'no-store' }),
    data = (await resp.json()) as Snapshot & { error?: string }
  if (!resp.ok) throw new Error(data.error || 'تعذّر تحميل العيادة')
  return data
}
export async function submitAction(
  state: Snapshot,
  action: Action,
  opts: { target?: Access; file?: File },
) {
  const to = opts.target,
    body = JSON.stringify({ v: to?.v ?? state.v, action }),
    form = opts.file ? new FormData() : null
  if (form && opts.file) {
    form.set('file', opts.file)
    form.set('doc', body)
  }
  const resp = await fetch(addr(to?.id || state.id, to ? 'manager' : state.role), {
    method: 'POST',
    headers: form ? { 'x-wasl': '1' } : { 'x-wasl': '1', 'Content-Type': 'application/json' },
    body: form || body,
  })
  const res = (await resp.json()) as { error: string; label: string; newId?: string }
  return { res, ok: resp.ok, status: resp.status }
}
