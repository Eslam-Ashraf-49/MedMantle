/** Server-side policy kernel for the modular ERP. Never hydrate inputs from client assertions. */
export const MODULES = ['patient-book', 'accounting', 'inventory', 'pos', 'crm', 'contact-center', 'hr-payroll', 'reports-analytics'] as const
export type ModuleId = (typeof MODULES)[number]
export type EntitlementState = 'trial' | 'active' | 'grace' | 'suspended' | 'export-only' | 'closed'
export type Action = 'read' | 'create' | 'update' | 'approve' | 'correct' | 'export'
export const RESOURCES = {
  'patient-book': ['patient-directory', 'appointments', 'clinical-record', 'clinical-attachment', 'rehab', 'patient-payment'],
  accounting: ['journal', 'receivables', 'payables', 'financial-report', 'purchase-order', 'supplier', 'supplier-invoice'],
  inventory: ['product', 'stock-movement', 'stock-count', 'goods-receipt', 'production-order', 'quality-check'],
  pos: ['sale', 'refund', 'shift', 'sales-invoice', 'quotation'],
  crm: ['lead', 'campaign', 'marketing-consent'],
  'contact-center': ['case', 'interaction', 'appointment-request', 'order-request', 'team-report'],
  'hr-payroll': ['worker-record', 'attendance', 'payroll', 'commission'],
  'reports-analytics': ['report', 'dashboard'],
} as const satisfies Record<ModuleId, readonly string[]>
export type Resource = (typeof RESOURCES)[ModuleId][number]
const clinical = new Set<Resource>(['clinical-record', 'clinical-attachment', 'rehab'])
const operational = new Set<Resource>(['patient-directory', 'appointments', 'patient-payment'])
export type OperationalPatientScope = 'assigned' | 'branch'
const writeActions = new Set<Action>(['create', 'update', 'approve', 'correct'])
const actions = new Set<Action>(['read', 'create', 'update', 'approve', 'correct', 'export'])
export type Scope = { tenantId: string; branchId: string; module: ModuleId; resource: Resource; action: Action; patientId?: string; releasedToPatient?: boolean }
export type Grant = { branchId: string; module: ModuleId; resource: Resource; actions: readonly Action[]; patientScope?: OperationalPatientScope }
export type Membership = { tenantId: string; userId: string; active: boolean; kind: 'staff' | 'patient' | 'platform-support'; branchIds: readonly string[]; grants: readonly Grant[]; careAssignments: readonly { branchId: string; patientId: string }[]; operationalAssignments: readonly { branchId: string; patientId: string; resource: Resource }[]; patientId?: string }
export type Entitlement = { tenantId: string; branchId: string; module: ModuleId; state: EntitlementState }
/** Explicit server-authorized continuity for records during suspended/export-only state. Never derives from billing role. */
export type Continuity = { tenantId: string; branchId: string; module: ModuleId; userId: string; actions: readonly ('read' | 'export')[] }
export type ClinicalExportApproval = { tenantId: string; branchId: string; userId: string; patientId: string; resource: Resource; expiresAt: number; revoked: boolean }
export type Decision = { allowed: true } | { allowed: false; reason: 'invalid-scope' | 'inactive-membership' | 'tenant' | 'branch' | 'entitlement' | 'grant' | 'care-scope' | 'patient-scope' | 'support-denied' | 'continuity' | 'clinical-export-approval' | 'operational-scope' | 'patient-export-approval' }
const deny = (reason: Extract<Decision, { allowed: false }>['reason']): Decision => ({ allowed: false, reason })
const validScope = (s: Scope) => MODULES.includes(s.module) && (RESOURCES[s.module] as readonly Resource[]).includes(s.resource) && actions.has(s.action) && !!s.tenantId && !!s.branchId
/** A resource belongs to exactly one module. Membership, grants, entitlement, and object scope all intersect. */
export function authorize(member: Membership, entitlements: readonly Entitlement[], s: Scope, continuity: readonly Continuity[] = [], exportApprovals: readonly ClinicalExportApproval[] = [], now = Date.now()): Decision {
  if (!validScope(s)) return deny('invalid-scope')
  if (!member.active || !member.userId || !['staff', 'patient', 'platform-support'].includes(member.kind)) return deny('inactive-membership')
  if (member.tenantId !== s.tenantId) return deny('tenant')
  if (!member.branchIds.includes(s.branchId)) return deny('branch')
  if (member.kind === 'platform-support') return deny('support-denied')
  const ent = entitlements.filter(e => e.tenantId === s.tenantId && e.branchId === s.branchId && e.module === s.module)
  if (ent.length !== 1 || ent[0].state === 'closed') return deny('entitlement')
  const state = ent[0].state
  if (state !== 'trial' && state !== 'active' && state !== 'grace') {
    if (state !== 'suspended' && state !== 'export-only') return deny('entitlement')
    if (writeActions.has(s.action) || (state === 'export-only' && s.action !== 'export')) return deny('entitlement')
    if (!continuity.some(c => c.tenantId === s.tenantId && c.branchId === s.branchId && c.module === s.module && c.userId === member.userId && c.actions.some(a => a === s.action))) return deny('continuity')
  }
  const grants = member.grants.filter(g => g.branchId === s.branchId && g.module === s.module && g.resource === s.resource && g.actions.includes(s.action))
  if (!grants.length) return deny('grant')
  if (member.kind === 'patient') {
    if (s.module !== 'patient-book' || s.action !== 'read' || !member.patientId || s.patientId !== member.patientId || s.releasedToPatient !== true || !['appointments', 'clinical-record', 'clinical-attachment', 'rehab', 'patient-payment'].includes(s.resource)) return deny('patient-scope')
  } else if (clinical.has(s.resource)) {
    // No wildcard or ownership bypass. Collection reads require per-object checks by the repository.
    if (!s.patientId || !member.careAssignments.some(c => c.branchId === s.branchId && c.patientId === s.patientId)) return deny('care-scope')
  } else if (operational.has(s.resource)) {
    // Explicit branch-wide operational grants are not clinical access; assigned grants are resource+patient scoped.
    // The object branch and patient ID must come from the server's repository.
    if (!s.patientId || !grants.some(g => g.patientScope === 'branch' || (g.patientScope === 'assigned' && member.operationalAssignments.some(a => a.branchId === s.branchId && a.patientId === s.patientId && a.resource === s.resource)))) return deny('operational-scope')
  }
  if ((clinical.has(s.resource) || operational.has(s.resource)) && s.action === 'export' && !exportApprovals.some(a => !a.revoked && a.expiresAt > now && a.tenantId === s.tenantId && a.branchId === s.branchId && a.userId === member.userId && a.patientId === s.patientId && a.resource === s.resource)) return deny(clinical.has(s.resource) ? 'clinical-export-approval' : 'patient-export-approval')
  return { allowed: true }
}
/** Only an explicit delegated grant can be transferred. A user cannot grant themselves permissions. */
export function canDelegate(actor: Membership, target: Membership, grant: Grant, delegable: readonly Grant[]): boolean {
  if (!actor.active || actor.kind !== 'staff' || !target.active || target.kind !== 'staff' || actor.userId === target.userId || actor.tenantId !== target.tenantId || !actor.branchIds.includes(grant.branchId) || !target.branchIds.includes(grant.branchId)) return false
  if (operational.has(grant.resource) && grant.patientScope !== 'assigned' && grant.patientScope !== 'branch') return false
  if (!grant.actions.length || !grant.actions.every(action => validScope({ tenantId: actor.tenantId, branchId: grant.branchId, module: grant.module, resource: grant.resource, action }))) return false
  const covers = (g: Grant, action: Action) => g.branchId === grant.branchId && g.module === grant.module && g.resource === grant.resource && g.actions.includes(action) && (!operational.has(grant.resource) || g.patientScope === 'branch' || (g.patientScope === 'assigned' && grant.patientScope === 'assigned'))
  return grant.actions.every(action => actor.grants.some(g => covers(g, action)) && delegable.some(g => covers(g, action)))
}
