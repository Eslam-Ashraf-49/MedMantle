import { sessionBinding, sessionFence } from './proof-session'
import { authorize, type Action, type ClinicalExportApproval, type Continuity, type Decision, type Entitlement, type Grant, type Membership, type ModuleId, type Resource, type Scope } from './access'

/** Narrow read port, compatible with D1's prepare/bind/first and the local Node SQLite fixture. */
export interface AccessReader {
  prepare(sql: string): { bind(...values: (string | number)[]): { first<T>(): Promise<T | null> } }
}
/** Values the route may choose: tenant/branch/object identifier; module/resource/action is server-fixed. No client role, patient, approvals or release flags. */
export type ObjectRequest = { tenantId: string; branchId: string; module: ModuleId; resource: Resource; objectId: string; action: Action }
type Row = { kind: Membership['kind']; active: number; memberPatient: string | null; patientId: string | null; released: number; grants: string; care: string; operational: string; entitlements: string; continuity: string; approvals: string; payloadResource: string | null; displayName: string | null; scheduledAt: string | null; appointmentStatus: string | null; amountMinor: number | null; currency: string | null; paymentStatus: string | null }
// One statement: consistent authorization/metadata snapshot, narrow actor and object.
// A narrow operational read/export projection and authorization use this same statement.
// Future write operations need a transaction/revision guard and reauthorization; no later unchecked query.
// Legacy Office records are not automatically migrated.
const QUERY = `WITH
 m AS (SELECT m.tenant_id,m.user_id,m.kind,m.active,m.patient_id FROM erp_memberships m JOIN erp_branch_members b ON b.tenant_id=m.tenant_id AND b.user_id=m.user_id WHERE m.tenant_id=?1 AND b.branch_id=?2 AND m.user_id=?3 AND ${sessionFence(8)}),
 o AS (SELECT * FROM erp_object_index WHERE tenant_id=?1 AND branch_id=?2 AND module_id=?4 AND resource=?5 AND object_id=?6)
 SELECT m.kind,m.active,m.patient_id AS memberPatient,o.patient_id AS patientId,o.released_to_patient AS released,
 p.resource AS payloadResource,p.display_name AS displayName,p.scheduled_at AS scheduledAt,p.appointment_status AS appointmentStatus,p.amount_minor AS amountMinor,p.currency,p.payment_status AS paymentStatus,
 (SELECT json_group_array(json_object('branchId',g.branch_id,'module',g.module_id,'resource',g.resource,'actions',json_array(g.action),'patientScope',g.patient_scope)) FROM erp_grants g WHERE g.tenant_id=m.tenant_id AND g.branch_id=o.branch_id AND g.user_id=m.user_id AND g.module_id=o.module_id AND g.resource=o.resource) AS grants,
 (SELECT json_group_array(json_object('branchId',c.branch_id,'patientId',c.patient_id)) FROM erp_care_assignments c WHERE c.tenant_id=m.tenant_id AND c.branch_id=o.branch_id AND c.user_id=m.user_id AND c.patient_id=o.patient_id) AS care,
 (SELECT json_group_array(json_object('branchId',a.branch_id,'patientId',a.patient_id,'resource',a.resource)) FROM erp_operational_assignments a WHERE a.tenant_id=m.tenant_id AND a.branch_id=o.branch_id AND a.user_id=m.user_id AND a.patient_id=o.patient_id AND a.resource=o.resource) AS operational,
 (SELECT json_group_array(json_object('tenantId',e.tenant_id,'branchId',e.branch_id,'module',e.module_id,'state',e.state)) FROM erp_entitlements e WHERE e.tenant_id=o.tenant_id AND e.branch_id=o.branch_id AND e.module_id=o.module_id) AS entitlements,
 (SELECT json_group_array(json_object('tenantId',c.tenant_id,'branchId',c.branch_id,'module',c.module_id,'userId',c.user_id,'actions',json_array(c.action))) FROM erp_continuity c JOIN erp_memberships approver ON approver.tenant_id=c.tenant_id AND approver.user_id=c.approved_by AND approver.active=1 AND approver.kind='staff' JOIN erp_continuity_authorities authority ON authority.tenant_id=c.tenant_id AND authority.branch_id=c.branch_id AND authority.user_id=c.approved_by AND authority.module_id=c.module_id WHERE c.tenant_id=m.tenant_id AND c.branch_id=o.branch_id AND c.user_id=m.user_id AND c.module_id=o.module_id AND c.revoked=0 AND c.expires_at>?7) AS continuity,
 (SELECT json_group_array(json_object('tenantId',a.tenant_id,'branchId',a.branch_id,'userId',a.user_id,'patientId',a.patient_id,'resource',a.resource,'expiresAt',a.expires_at,'revoked',a.revoked)) FROM erp_patient_export_approvals a JOIN erp_memberships approver ON approver.tenant_id=a.tenant_id AND approver.user_id=a.approved_by AND approver.active=1 AND approver.kind='staff' JOIN erp_export_custodians custodian ON custodian.tenant_id=a.tenant_id AND custodian.branch_id=a.branch_id AND custodian.user_id=a.approved_by AND custodian.resource=a.resource WHERE a.tenant_id=m.tenant_id AND a.branch_id=o.branch_id AND a.user_id=m.user_id AND a.patient_id=o.patient_id AND a.resource=o.resource AND a.revoked=0 AND a.expires_at>?7) AS approvals
 FROM m CROSS JOIN o LEFT JOIN erp_operational_records p ON p.tenant_id=o.tenant_id AND p.branch_id=o.branch_id AND p.module_id=o.module_id AND p.resource=o.resource AND p.object_id=o.object_id;`

export type ObjectDecision = Decision | { allowed: false; reason: 'unavailable' }
/** Do not disclose object existence to an unentitled caller. Missing membership/object -> same result. */
async function hydrateDecision(db: AccessReader, authenticatedUserId: string, request: ObjectRequest, now: number, sessionDigest?: string): Promise<{decision: ObjectDecision; row?: Row}> {
  if (!authenticatedUserId || !request.tenantId || !request.branchId || !request.objectId) return { decision: { allowed: false, reason: 'unavailable' } }
  const row = await db.prepare(QUERY).bind(request.tenantId, request.branchId, authenticatedUserId, request.module, request.resource, request.objectId, now, sessionBinding(sessionDigest)).first<Row>()
  if (!row) return { decision: { allowed: false, reason: 'unavailable' } }
  const scope: Scope = { tenantId: request.tenantId, branchId: request.branchId, module: request.module, resource: request.resource, action: request.action, patientId: row.patientId ?? undefined, releasedToPatient: row.released === 1 }
  const member: Membership = { tenantId: request.tenantId, userId: authenticatedUserId, active: row.active === 1, kind: row.kind, branchIds: [request.branchId], patientId: row.memberPatient ?? undefined, grants: (JSON.parse(row.grants) as Grant[]).map(g => ({ ...g, patientScope: g.patientScope ?? undefined })), careAssignments: JSON.parse(row.care), operationalAssignments: JSON.parse(row.operational) }
  const approvals = (JSON.parse(row.approvals) as (Omit<ClinicalExportApproval,'revoked'> & { revoked: number })[]).map(a=>({...a,revoked:a.revoked!==0}))
  return { decision: authorize(member, JSON.parse(row.entitlements) as Entitlement[], scope, JSON.parse(row.continuity) as Continuity[], approvals, now), row }
}

export async function authorizeExistingObject(db: AccessReader, authenticatedUserId: string, request: ObjectRequest, now = Date.now()): Promise<ObjectDecision> {
  return (await hydrateDecision(db, authenticatedUserId, request, now)).decision
}

export const OPERATIONAL_RESOURCES = ['patient-directory', 'appointments', 'patient-payment'] as const
export type OperationalResource = (typeof OPERATIONAL_RESOURCES)[number]
export type OperationalObject = { resource: OperationalResource; id: string; patientId: string } & (
  { resource: 'patient-directory'; displayName: string } |
  { resource: 'appointments'; scheduledAt: string; status: string } |
  { resource: 'patient-payment'; amountMinor: number; currency: string; status: string }
)
/** Shared narrow projection; collection and object reads use identical validation. */
export type ProjectionRow = Pick<Row, 'patientId' | 'displayName' | 'scheduledAt' | 'appointmentStatus' | 'amountMinor' | 'currency' | 'paymentStatus'>
export function projectOperationalObject(resource: OperationalResource, id: string, row: ProjectionRow): OperationalObject | null {
  const patientId = row.patientId
  if (!patientId || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return null
  switch (resource) {
    case 'patient-directory': return typeof row.displayName === 'string' && row.displayName.length > 0 && row.displayName.length <= 150 ? { resource: resource, id, patientId, displayName: row.displayName } : null
    case 'appointments': return typeof row.scheduledAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(row.scheduledAt) && typeof row.appointmentStatus === 'string' && ['scheduled','confirmed','arrived','completed','cancelled','no-show'].includes(row.appointmentStatus) ? { resource: resource, id, patientId, scheduledAt: row.scheduledAt, status: row.appointmentStatus } : null
    case 'patient-payment': return typeof row.amountMinor === 'number' && Number.isSafeInteger(row.amountMinor) && row.amountMinor >= 0 && typeof row.currency === 'string' && /^[A-Z]{3}$/.test(row.currency) && typeof row.paymentStatus === 'string' && ['pending','paid','refunded','void'].includes(row.paymentStatus) ? { resource: resource, id, patientId, amountMinor: row.amountMinor, currency: row.currency, status: row.paymentStatus } : null
    default: return null
  }
}

/** Read/export the allowlisted projection from the SAME DB statement as authorization metadata. No second fetch. */
export async function readOperationalObject(db: AccessReader, authenticatedUserId: string, request: ObjectRequest, now = Date.now(), sessionDigest?: string): Promise<OperationalObject | null> {
  if (request.module !== 'patient-book' || !OPERATIONAL_RESOURCES.some(r => r === request.resource) || !['read','export'].includes(request.action)) return null
  const { decision, row } = await hydrateDecision(db, authenticatedUserId, request, now, sessionDigest)
  if (!decision.allowed || !row?.patientId || row.payloadResource !== request.resource) return null
  return projectOperationalObject(request.resource as OperationalResource, request.objectId, row)
}
