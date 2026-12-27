import { env } from 'cloudflare:workers'
import { authenticateProofSession } from '@/lib/foundation/proof-session'
import { handleAppointmentHttp } from '@/lib/foundation/appointment-http'
export const dynamic='force-dynamic'
// Synthetic-only schema/endpoint. No production activation until trusted ingress and full authorization lifecycle are verified.
const handle=(req:Request)=>handleAppointmentHttp(req,{enabled:env.ERP_ACCESS_PROOF==='1',authenticatedIdentity:()=>authenticateProofSession(env.DB,req.headers.get('cookie')),database:env.DB})
export const GET=handle
export const POST=handle
