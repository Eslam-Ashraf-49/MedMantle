import { env } from 'cloudflare:workers'
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { authenticateProofSession } from '@/lib/foundation/proof-session'
import PatientBookProof from './patient-book-proof'

export const dynamic = 'force-dynamic'
/** Separate and default-off, synthetic tenant/branch only. Production ingress verification remains mandatory. */
export default async function Page(){
  if(env.ERP_ACCESS_PROOF!=='1')notFound()
  const session=await authenticateProofSession(env.DB,(await headers()).get('cookie'))
  if(!session)notFound()
  return <PatientBookProof tenantId={session.tenantId} branchId={session.branchId} />
}
