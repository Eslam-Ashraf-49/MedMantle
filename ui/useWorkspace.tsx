'use client'
import { useState, useEffect, useRef } from 'react'
import { type Snapshot, type Action, type Access } from '@/lib/clinic'
import { type Screen, type Show, type Popup } from '@/ui/types'
import { loadSnapshot, submitAction } from '@/ui/api'
export function useWorkspace() {
  const [s, set] = useState<Snapshot | null>(null),
    [busy, setBusy] = useState(false),
    [screen, page] = useState<Screen>('home'),
    [drawer, toggle] = useState(false),
    [pop, popup] = useState<Popup | null>(null),
    [err, error] = useState(''),
    [toast, say] = useState('')
  const ticket = useRef(0),
    lock = useRef(false)
  const show: Show = (p) => {
    error('')
    popup(p)
    toggle(false)
  }
  async function load(id = '', as = '', dest?: Screen) {
    const seq = ++ticket.current
    const data = await loadSnapshot(id, as)
    if (seq !== ticket.current) return
    set(data)
    if (dest) page(data.id === 'admin' ? 'admin' : dest)
    if (data.id === 'admin') page('admin')
  }
  function go(x: Screen) {
    if (x === 'admin' && s?.id !== 'admin') {
      choose('admin')
      return
    }
    page(x)
    show(null)
    window.scrollTo(0, 0)
  }
  async function choose(id: string, as = '', dest: Screen = 'home') {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    show(null)
    try {
      await load(id, as, dest)
      window.scrollTo(0, 0)
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'تعذّر الاتصال بالخادم')
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  useEffect(() => {
    choose('')
  }, [])
  useEffect(() => {
    if (!toast) return
    const h = setTimeout(() => say(''), 3600)
    return () => clearTimeout(h)
  }, [toast])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && s && screen !== 'admin') {
        e.preventDefault()
        show({ type: 'search' })
      }
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [s, screen])
  async function save(
    action: Action,
    opts: { target?: Access; file?: File; after?: Popup | null; enter?: boolean } = {},
  ) {
    if (lock.current || !s) return
    const state = s
    setBusy(true)
    lock.current = true
    error('')
    try {
      const { res, ok, status } = await submitAction(state, action, opts)
      if (!ok) {
        if (status === 409 && res.error?.includes('تغيّرت')) {
          show(null)
          await load(state.id, state.role)
        }
        throw new Error(res.error || 'لم يُحفظ التغيير')
      }
      try {
        await load(
          opts.enter ? res.newId : state.id,
          opts.enter ? '' : state.role,
          opts.enter ? 'home' : undefined,
        )
      } catch {
        show(null)
        throw new Error('تم الحفظ. حدّث الصفحة لعرض البيانات الجديدة.')
      }
      show(opts.after || null)
      say(res.label)
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'تعذّر الاتصال بالخادم')
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  return { s, busy, screen, drawer, toggle, show, pop, toast, say, err, go, save, choose }
}
