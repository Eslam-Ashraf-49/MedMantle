'use client'
import { type Ctx } from '@/ui/types'
import { navAllowed } from '@/ui/common'
import { Platform } from '@/ui/screens/Platform'
import { Overview } from '@/ui/screens/Overview'
import { Appointments } from '@/ui/screens/Appointments'
import { Patients } from '@/ui/screens/Patients'
import { Packages } from '@/ui/screens/Packages'
import { Reminders } from '@/ui/screens/Reminders'
import { Finance } from '@/ui/screens/Finance'
import { Team } from '@/ui/screens/Team'
import { Preferences } from '@/ui/screens/Preferences'
const views = {
  home: Overview,
  schedule: Appointments,
  patients: Patients,
  packs: Packages,
  messages: Reminders,
  finance: Finance,
  team: Team,
  settings: Preferences,
  admin: Platform,
}
export function Clinic(ctx: Ctx) {
  const View = navAllowed(ctx.role, ctx.screen) ? views[ctx.screen] : Overview
  return <View {...ctx} />
}
