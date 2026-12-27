import { hasProofIdentity } from './proof-session'
import { listOperationalObjects, validCollectionQuery, type CollectionQuery, type CollectionReader } from './operational-collection'
import type { OperationalResource } from './context'
const respond = (value: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...extra } })
export interface CollectionHttpDependencies {
  enabled: boolean
  allowInjectedIdentityForTests?: boolean
  authenticatedIdentity(): Promise<{ userId: string; sessionDigest?: string } | null>
  database?: CollectionReader
  now?(): number
}
/** No bulk export, count, clinical search, write, or client identity override is exposed. */
export async function handleCollectionHttp(req: Request, deps: CollectionHttpDependencies): Promise<Response> {
  if (!deps.enabled) return respond({ error: 'unavailable' }, 404)
  if (req.method !== 'GET') return respond({ error: 'method-not-allowed' }, 405, { Allow: 'GET' })
  try {
    const identity = await deps.authenticatedIdentity()
    if (!hasProofIdentity(identity, deps.allowInjectedIdentityForTests)) return respond({ error: 'authentication-required' }, 401)
    if (!deps.database) return respond({ error: 'service-unavailable' }, 503)
    const query = new URL(req.url).searchParams
    const keys = ['tenant','branch','resource','limit','after','q']
    if ([...query.keys()].some(k => !keys.includes(k)) || keys.some(k => query.getAll(k).length > 1)) return respond({ error: 'invalid-request' }, 400)
    const limit = query.get('limit') ?? '25'
    if (!/^[1-9][0-9]{0,2}$/.test(limit)) return respond({ error: 'invalid-request' }, 400)
    const options: CollectionQuery = { tenantId: query.get('tenant') ?? '', branchId: query.get('branch') ?? '', resource: query.get('resource') as OperationalResource, limit: Number(limit), after: query.get('after') ?? undefined, search: query.get('q') ?? undefined }
    if (!validCollectionQuery(options)) return respond({ error: 'invalid-request' }, 400)
    return respond(await listOperationalObjects(deps.database, identity.userId, options, deps.now?.() ?? Date.now(), identity.sessionDigest))
  } catch { return respond({ error: 'service-unavailable' }, 503) }
}
