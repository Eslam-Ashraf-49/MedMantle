import { env } from 'cloudflare:workers'
import { authenticateProofSession } from '@/lib/foundation/proof-session'
import { handleOperationalHttp } from '@/lib/foundation/operational-http'

export const dynamic = 'force-dynamic'
// This is an opt-in isolated proof, never a replacement for authentication or a deployed clinical migration.
// Only enable after trusted ingress authentication and synthetic DB provisioning have been verified.
export async function GET(req: Request) {
  return handleOperationalHttp(req, {
    enabled: env.ERP_ACCESS_PROOF === '1',
    authenticatedIdentity: () => authenticateProofSession(env.DB,req.headers.get('cookie')),
    database: env.DB,
  })
}
