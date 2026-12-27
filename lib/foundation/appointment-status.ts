import { sessionBinding, sessionFence } from './proof-session'
import type { AccessReader } from './context'
export const APPOINTMENT_STATUSES=['scheduled','confirmed','arrived','completed','cancelled','no-show'] as const
export type AppointmentStatus=typeof APPOINTMENT_STATUSES[number]
export type AppointmentTarget={tenantId:string;branchId:string;objectId:string}
export type AppointmentCommand={expectedRevision:number;status:'confirmed'|'cancelled';idempotencyKey:string}
export type AppointmentVersion={status:AppointmentStatus;revision:number}
export type AppointmentResult={status:'confirmed'|'cancelled';revision:number;replayed:boolean}
export const isId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v)
export const validTarget=(t:AppointmentTarget)=>isId(t.tenantId)&&isId(t.branchId)&&isId(t.objectId)
export const validCommand=(c:AppointmentCommand)=>Number.isSafeInteger(c.expectedRevision)&&c.expectedRevision>=0&&c.expectedRevision<Number.MAX_SAFE_INTEGER&&['confirmed','cancelled'].includes(c.status)&&typeof c.idempotencyKey==='string'&&/^[a-zA-Z0-9_-]{12,128}$/.test(c.idempotencyKey)
// Scope derived from the authenticated actor, persisted object and exact read+update grants. No continuity for writes.
// Same CTE used for edit state, conditional atomic write, and reauthorized exact replay. Keep trigger policy and kernel parity tested.
const TARGET=`WITH target AS (
 SELECT m.tenant_id,bm.branch_id,m.user_id,o.object_id,o.patient_id,p.appointment_status,p.revision
 FROM erp_memberships m
 JOIN erp_branch_members bm ON bm.tenant_id=m.tenant_id AND bm.user_id=m.user_id AND bm.branch_id=?2
 JOIN erp_entitlements e ON e.tenant_id=m.tenant_id AND e.branch_id=bm.branch_id AND e.module_id='patient-book' AND e.state IN ('trial','active','grace')
 JOIN erp_object_index o ON o.tenant_id=m.tenant_id AND o.branch_id=bm.branch_id AND o.module_id='patient-book' AND o.resource='appointments' AND o.object_id=?4
 JOIN erp_operational_records p ON p.tenant_id=o.tenant_id AND p.branch_id=o.branch_id AND p.module_id=o.module_id AND p.resource=o.resource AND p.object_id=o.object_id
 WHERE m.tenant_id=?1 AND m.user_id=?3 AND m.active=1 AND m.kind='staff' AND o.patient_id IS NOT NULL AND ${sessionFence(5)}
 AND 2=(SELECT count(*) FROM erp_grants g WHERE g.tenant_id=m.tenant_id AND g.branch_id=bm.branch_id AND g.user_id=m.user_id AND g.module_id='patient-book' AND g.resource='appointments' AND g.action IN ('read','update') AND (g.patient_scope='branch' OR (g.patient_scope='assigned' AND EXISTS (SELECT 1 FROM erp_operational_assignments a WHERE a.tenant_id=o.tenant_id AND a.branch_id=o.branch_id AND a.user_id=m.user_id AND a.patient_id=o.patient_id AND a.resource='appointments'))))
)`
const GET=`${TARGET} SELECT appointment_status AS status,revision FROM target;`
const APPLY=`${TARGET}
 INSERT INTO erp_appointment_status_events(tenant_id,branch_id,actor_id,object_id,patient_id,idempotency_key,old_status,new_status,old_revision,new_revision,occurred_at)
 SELECT tenant_id,branch_id,user_id,object_id,patient_id,?8,appointment_status,?7,revision,revision+1,?9 FROM target
 WHERE revision=?6 AND ((appointment_status='scheduled' AND ?7 IN ('confirmed','cancelled')) OR (appointment_status='confirmed' AND ?7='cancelled'))
 ON CONFLICT(tenant_id,branch_id,actor_id,idempotency_key) DO NOTHING
 RETURNING new_status AS status,new_revision AS revision;`
const REPLAY=`${TARGET}
 SELECT e.new_status AS status,e.new_revision AS revision FROM target t
 JOIN erp_appointment_status_events e ON e.tenant_id=t.tenant_id AND e.branch_id=t.branch_id AND e.actor_id=t.user_id AND e.object_id=t.object_id AND e.patient_id=t.patient_id
 WHERE e.idempotency_key=?8 AND e.old_revision=?6 AND e.new_status=?7;`
const version=(row:AppointmentVersion|null)=>row&&APPOINTMENT_STATUSES.includes(row.status)&&Number.isSafeInteger(row.revision)&&row.revision>=0?{status:row.status,revision:row.revision}:null
const binds=(actor:string,t:AppointmentTarget,sessionDigest?:string)=>[t.tenantId,t.branchId,actor,t.objectId,sessionBinding(sessionDigest)] as const
export async function readEditableAppointment(db:AccessReader,actor:string,t:AppointmentTarget,sessionDigest?:string):Promise<AppointmentVersion|null>{
 if(!actor||!validTarget(t))return null
 return version(await db.prepare(GET).bind(...binds(actor,t,sessionDigest)).first<AppointmentVersion>())
}
export async function changeAppointmentStatus(db:AccessReader,actor:string,t:AppointmentTarget,c:AppointmentCommand,now=Date.now(),sessionDigest?:string):Promise<AppointmentResult|null>{
 if(!actor||!validTarget(t)||!validCommand(c)||!Number.isSafeInteger(now)||now<=0)return null
 const values=[...binds(actor,t,sessionDigest),c.expectedRevision,c.status,c.idempotencyKey] as const
 const inserted=version(await db.prepare(APPLY).bind(...values,now).first<AppointmentVersion>())
 if(inserted){if(inserted.revision!==c.expectedRevision+1||inserted.status!==c.status)throw new Error('unexpected-appointment-result');return {status:c.status,revision:inserted.revision,replayed:false}}
 // No new write occurred. A replay is authorized anew and tied to exact actor, scope, object, patient and payload.
 const previous=version(await db.prepare(REPLAY).bind(...values).first<AppointmentVersion>())
 return previous&&previous.status===c.status&&previous.revision===c.expectedRevision+1?{status:c.status,revision:previous.revision,replayed:true}:null
}
