import { hasProofIdentity } from './proof-session'
import { OPERATIONAL_RESOURCES, readOperationalObject, type AccessReader, type OperationalResource } from './context'

const safeHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}
const respond = (value: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(value, { status, headers: { ...safeHeaders, ...extra } })

export interface OperationalHttpDependencies {
  enabled: boolean
  allowInjectedIdentityForTests?: boolean
  authenticatedIdentity(): Promise<{ userId: string; sessionDigest?: string } | null>
  database?: AccessReader
  now?(): number
}

/** Read-only, one-object slice; no client supplied identity, patient scope, role, release, approvals or arbitrary action. */
export async function handleOperationalHttp(req: Request, deps: OperationalHttpDependencies): Promise<Response> {
  if (!deps.enabled) return respond({ error: 'unavailable' }, 404)
  if (req.method !== 'GET') return respond({ error: 'method-not-allowed' }, 405, { Allow: 'GET' })
  try {
    const identity = await deps.authenticatedIdentity()
    if (!hasProofIdentity(identity, deps.allowInjectedIdentityForTests)) return respond({ error: 'authentication-required' }, 401)
    if (!deps.database) return respond({ error: 'service-unavailable' }, 503)
    const query = new URL(req.url).searchParams
    const keys = ['tenant', 'branch', 'resource', 'id', 'mode']
    if ([...query.keys()].some(k => !keys.includes(k)) || keys.some(k => query.getAll(k).length > 1)) return respond({ error: 'invalid-request' }, 400)
    const tenantId = query.get('tenant') || '', branchId = query.get('branch') || '', objectId = query.get('id') || ''
    const resource = query.get('resource') as OperationalResource, mode = query.get('mode') || 'read'
    const validId = (value: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(value)
    if (!validId(tenantId) || !validId(branchId) || !validId(objectId) || !OPERATIONAL_RESOURCES.includes(resource) || !['read', 'export'].includes(mode)) return respond({ error: 'invalid-request' }, 400)
    const item = await readOperationalObject(deps.database, identity.userId, { tenantId, branchId, objectId, module: 'patient-book', resource, action: mode === 'export' ? 'export' : 'read' }, deps.now?.() ?? Date.now(), identity.sessionDigest)
    // Uniform response: never expose existence, scope failure reason, PHI or metadata about other patients/tenants.
    if (!item) return respond({ error: 'unavailable' }, 404)
    return respond({ item }, 200, mode === 'export' ? { 'Content-Disposition': `attachment; filename="patient-book-${resource}.json"` } : {})
  } catch {
    // No raw exception/SQL/scope/user/PHI logging. Unknown schema or backend errors fail closed.
    return respond({ error: 'service-unavailable' }, 503)
  }
}
