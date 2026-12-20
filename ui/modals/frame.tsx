'use client'
import { type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { type Popup, type ModalProps } from '@/ui/types'
import { Avatar, PopupWindow } from '@/ui/common'
export function useFrame(ctx: ModalProps) {
  const { busy, show, err, patient } = ctx
  const close = () => {
    if (!busy) show(null)
  }
  const opened = (title: string, body: ReactNode, wide = false, back?: Popup) => (
    <PopupWindow title={title} wide={wide} close={close} back={back ? () => show(back) : undefined}>
      {body}
      {err && (
        <div role="alert" className="warn">
          {err}
        </div>
      )}
    </PopupWindow>
  )
  const file = (id: string) => ({ type: 'file', pid: id })
  const person = (id: string) => (
    <button className="person focus-person" onClick={() => show(file(id))}>
      <Avatar s={patient(id).name} />
      <span className="stack">
        <b>{patient(id).name}</b>
        <small dir="ltr">{patient(id).phone}</small>
      </span>
      <ChevronLeft size={17} />
    </button>
  )
  return { opened, file, person, close }
}
