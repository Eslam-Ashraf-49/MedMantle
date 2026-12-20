import { check, canWrite } from '../clinic'
import type { Context, Handler } from './contracts'
import { updateClinic, savePatient } from './practice'
import { sellPack, recordPayment } from './packages'
import { book, changeStatus } from './appointments'
import { addNote, addPhoto } from './clinical'
import { followUp } from './messaging'
export const clinicalCommands = new Map<string, Handler>([
  ['settings', updateClinic],
  ['patient', savePatient],
  ['pack', sellPack],
  ['payment', recordPayment],
  ['visit', book],
  ['portal', book],
  ['reschedule', book],
  ['status', changeStatus],
  ['note', addNote],
  ['photo', addPhoto],
  ['message', followUp],
])
export function run(ctx: Context, registry: ReadonlyMap<string, Handler> = clinicalCommands) {
  check(canWrite(ctx.role, ctx.a.op), 'الصلاحية غير كافية', 403)
  const handle = registry.get(ctx.a.op)
  check(handle, 'إجراء غير متاح')
  return handle(ctx)
}
