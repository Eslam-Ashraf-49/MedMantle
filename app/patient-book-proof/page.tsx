import { env } from 'cloudflare:workers'
import { notFound } from 'next/navigation'
import { requireChatGPTUser } from '../chatgpt-auth'
import PatientBookProof from './patient-book-proof'

export const dynamic = 'force-dynamic'
/** Separate and default-off, synthetic tenant/branch only. Production ingress verification remains mandatory. */
export default async function Page(){
  if(env.ERP_ACCESS_PROOF!=='1')notFound()
  await requireChatGPTUser('/patient-book-proof')
  return <PatientBookProof tenantId="tenant-a" branchId="branch-a" />
}
