import { env } from 'cloudflare:workers'
import { authenticateProofSession } from '@/lib/foundation/proof-session'
import { handleCollectionHttp } from '@/lib/foundation/collection-http'

export const dynamic = 'force-dynamic'
/** Synthetic proof only; trusted ingress and migration remain deployment gates. */
export async function GET(req: Request) {
  return handleCollectionHttp(req, { enabled: env.ERP_ACCESS_PROOF === '1', authenticatedIdentity: () => authenticateProofSession(env.DB,req.headers.get('cookie')), database: env.DB })
}
