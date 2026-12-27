import type { AccessReader } from './context'

/** Proof-only opaque credential. No identity asserted by caller headers, no issuance endpoint. */
export const PROOF_SESSION_COOKIE = '__Host-medmantle-proof'
export type ProofSession = { userId: string; tenantId: string; branchId: string; sessionDigest: string }
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const DIGEST = /^[a-f0-9]{64}$/

/** Only a trusted synthetic fixture/provisioner supplies the random 32-byte token.
 * Do not persist, log or embed the raw credential in code. */
export async function proofTokenDigest(token: string): Promise<string> {
  if (!TOKEN.test(token)) throw new Error('invalid-proof-token')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}

function tokenFromCookie(header: string | null): string | null {
  if (!header || header.length > 8192) return null
  const values = header.split(';').map(part => part.trim()).filter(part => part.startsWith(PROOF_SESSION_COOKIE + '='))
  if (values.length !== 1) return null
  const token = values[0].slice(PROOF_SESSION_COOKIE.length + 1)
  return TOKEN.test(token) ? token : null
}

/** The cookie is a bearer credential, not a role or identity claim. Current DB state is authoritative. */
export async function authenticateProofSession(db: AccessReader | undefined, cookieHeader: string | null): Promise<ProofSession | null> {
  const token = tokenFromCookie(cookieHeader)
  if (!token || !db) return null
  const sessionDigest = await proofTokenDigest(token)
  const row = await db.prepare(`SELECT s.user_id AS userId,s.tenant_id AS tenantId,s.branch_id AS branchId
    FROM erp_proof_sessions s
    JOIN erp_branch_members b ON b.tenant_id=s.tenant_id AND b.branch_id=s.branch_id AND b.user_id=s.user_id
    JOIN erp_memberships m ON m.tenant_id=s.tenant_id AND m.user_id=s.user_id
    WHERE s.token_digest=?1 AND s.revoked=0 AND s.issued_at_s<=unixepoch() AND s.expires_at_s>unixepoch() AND m.active=1`).bind(sessionDigest).first<Omit<ProofSession,'sessionDigest'>>()
  return row ? {...row, sessionDigest} : null
}

/** Public-facing handlers fail closed unless an opaque credential was resolved.
 * The explicit opt-in exists solely for older domain tests, never for app routes. */
export function hasProofIdentity(identity: {userId:string;sessionDigest?:string}|null, allowInjectedIdentityForTests=false): identity is {userId:string;sessionDigest?:string} {
  return !!identity?.userId && (identity.sessionDigest === undefined ? allowInjectedIdentityForTests : DIGEST.test(identity.sessionDigest))
}

/** Internal old test seam: undefined is permitted only for the pre-existing injected-identity tests.
 * All proof HTTP routes use authenticateProofSession and supply the digest; no public route omits it. */
export function sessionBinding(digest: string | undefined): string {
  if (digest === undefined) return ''
  if (!DIGEST.test(digest)) throw new Error('invalid-session-digest')
  return digest
}

/** Same-statement fence: scope and current session validated at query/commit rather than cached pre-check.
 * Parameter ordinal chosen by static callers; no request-controlled SQL. */
export function sessionFence(parameter: number): string {
  return `(?${parameter}='' OR EXISTS (SELECT 1 FROM erp_proof_sessions s WHERE s.token_digest=?${parameter} AND s.tenant_id=?1 AND s.branch_id=?2 AND s.user_id=?3 AND s.revoked=0 AND s.issued_at_s<=unixepoch() AND s.expires_at_s>unixepoch()))`
}
