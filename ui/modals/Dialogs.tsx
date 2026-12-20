'use client'
import { type ReactNode } from 'react'
import { type ModalProps } from '@/ui/types'
import { SubscriptionsDialog } from '@/ui/modals/SubscriptionsDialog'
import { AccountDialog } from '@/ui/modals/AccountDialog'
import { LookupDialog } from '@/ui/modals/LookupDialog'
import { StaffDialog } from '@/ui/modals/StaffDialog'
import { PatientDialog } from '@/ui/modals/PatientDialog'
import { PatientFileDialog } from '@/ui/modals/PatientFileDialog'
import { ClinicalDialog } from '@/ui/modals/ClinicalDialog'
import { FollowUpDialog } from '@/ui/modals/FollowUpDialog'
import { PackageDialog } from '@/ui/modals/PackageDialog'
import { PaymentDialog } from '@/ui/modals/PaymentDialog'
import { BalanceDialog } from '@/ui/modals/BalanceDialog'
import { VisitDialog } from '@/ui/modals/VisitDialog'
import { BookingDialog } from '@/ui/modals/BookingDialog'
const routes: Record<string, (p: ModalProps) => ReactNode> = {
  newClinic: SubscriptionsDialog,
  sub: SubscriptionsDialog,
  pause: SubscriptionsDialog,
  switch: AccountDialog,
  role: AccountDialog,
  info: AccountDialog,
  alerts: LookupDialog,
  search: LookupDialog,
  seat: StaffDialog,
  patient: PatientDialog,
  file: PatientFileDialog,
  note: ClinicalDialog,
  photo: ClinicalDialog,
  message: FollowUpDialog,
  pack: PackageDialog,
  pay: PaymentDialog,
  bundle: BalanceDialog,
  visit: VisitDialog,
  book: BookingDialog,
  portal: BookingDialog,
  success: BookingDialog,
}
export function Dialogs(props: ModalProps) {
  const Modal = routes[props.pop.type]
  return Modal ? <Modal {...props} /> : null
}
