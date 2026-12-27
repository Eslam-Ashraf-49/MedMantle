import { sessionBinding, sessionFence } from './proof-session'
import { OPERATIONAL_RESOURCES, projectOperationalObject, type OperationalObject, type OperationalResource, type ProjectionRow } from './context'

export interface CollectionReader {
  prepare(sql: string): { bind(...values: (string | number)[]): { all<T>(): Promise<{ results: T[] }> } }
}
export type CollectionQuery = { tenantId: string; branchId: string; resource: OperationalResource; after?: string; limit: number; search?: string }
export type OperationalPage = { items: OperationalObject[]; nextCursor: string | null }
const emptyPage = (): OperationalPage => ({ items: [], nextCursor: null })
const validId = (value: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(value)
export function validCollectionQuery(q: CollectionQuery) {
  return validId(q.tenantId) && validId(q.branchId) && OPERATIONAL_RESOURCES.includes(q.resource) &&
    Number.isInteger(q.limit) && q.limit >= 1 && q.limit <= 100 &&
    (q.after === undefined || validId(q.after)) &&
    (q.search === undefined || (q.resource === 'patient-directory' && q.search.length >= 1 && q.search.length <= 80 && !/[\u0000-\u001f\u007f]/.test(q.search)))
}
// The entitlement, read grant, operational assignment and patient release predicates mirror authorize() for READ only.
// Scope is intersected in SQL before keyset/windowing; no unchecked count, search or object fetch.
// Bound parameters only. The entitlement primary key ensures exactly one state for the scoped branch/module.
const QUERY = `WITH actor AS (
 SELECT m.tenant_id,m.user_id,m.kind,m.patient_id,g.patient_scope
 FROM erp_memberships m
 JOIN erp_branch_members bm ON bm.tenant_id=m.tenant_id AND bm.user_id=m.user_id AND bm.branch_id=?2
 JOIN erp_entitlements e ON e.tenant_id=m.tenant_id AND e.branch_id=bm.branch_id AND e.module_id='patient-book'
 JOIN erp_grants g ON g.tenant_id=m.tenant_id AND g.branch_id=bm.branch_id AND g.user_id=m.user_id AND g.module_id=e.module_id AND g.resource=?4 AND g.action='read'
 WHERE m.tenant_id=?1 AND m.user_id=?3 AND m.active=1 AND m.kind IN ('staff','patient') AND ${sessionFence(9)}
 AND (e.state IN ('trial','active','grace') OR (e.state='suspended' AND EXISTS (
   SELECT 1 FROM erp_continuity c
   JOIN erp_memberships approver ON approver.tenant_id=c.tenant_id AND approver.user_id=c.approved_by AND approver.active=1 AND approver.kind='staff'
   JOIN erp_continuity_authorities authority ON authority.tenant_id=c.tenant_id AND authority.branch_id=c.branch_id AND authority.user_id=c.approved_by AND authority.module_id=c.module_id
   WHERE c.tenant_id=m.tenant_id AND c.branch_id=bm.branch_id AND c.user_id=m.user_id AND c.module_id=e.module_id AND c.action='read' AND c.revoked=0 AND c.expires_at>?5
 )))
)
SELECT o.object_id AS id,o.patient_id AS patientId,p.display_name AS displayName,p.scheduled_at AS scheduledAt,p.appointment_status AS appointmentStatus,p.amount_minor AS amountMinor,p.currency,p.payment_status AS paymentStatus
FROM actor a JOIN erp_object_index o ON o.tenant_id=a.tenant_id AND o.branch_id=?2 AND o.module_id='patient-book' AND o.resource=?4
JOIN erp_operational_records p ON p.tenant_id=o.tenant_id AND p.branch_id=o.branch_id AND p.module_id=o.module_id AND p.resource=o.resource AND p.object_id=o.object_id
WHERE o.patient_id IS NOT NULL AND (
 (a.kind='patient' AND o.resource IN ('appointments','patient-payment') AND o.patient_id=a.patient_id AND o.released_to_patient=1)
 OR (a.kind='staff' AND (a.patient_scope='branch' OR (a.patient_scope='assigned' AND EXISTS (
  SELECT 1 FROM erp_operational_assignments s WHERE s.tenant_id=o.tenant_id AND s.branch_id=o.branch_id AND s.user_id=a.user_id AND s.patient_id=o.patient_id AND s.resource=o.resource
 ))))
)
AND (?6='' OR o.object_id COLLATE BINARY > ?6)
AND (?7='' OR (o.resource='patient-directory' AND instr(lower(p.display_name),lower(?7))>0))
ORDER BY o.object_id COLLATE BINARY LIMIT ?8;`

type CollectionRow = ProjectionRow & { id: string }
/** Empty, absent and forbidden collections have the same response. A cursor never confers access. */
export async function listOperationalObjects(db: CollectionReader, authenticatedUserId: string, q: CollectionQuery, now = Date.now(), sessionDigest?: string): Promise<OperationalPage> {
  if (!authenticatedUserId || !validCollectionQuery(q)) return emptyPage()
  const { results } = await db.prepare(QUERY).bind(q.tenantId, q.branchId, authenticatedUserId, q.resource, now, q.after ?? '', q.search ?? '', q.limit + 1, sessionBinding(sessionDigest)).all<CollectionRow>()
  if (results.length > q.limit + 1) throw new Error('invalid-collection-result')
  const items = results.map(row => {
    const item = projectOperationalObject(q.resource, row.id, row)
    if (!item) throw new Error('invalid-operational-projection')
    return item
  })
  const page = items.slice(0, q.limit)
  return { items: page, nextCursor: items.length > q.limit ? page[page.length - 1].id : null }
}
