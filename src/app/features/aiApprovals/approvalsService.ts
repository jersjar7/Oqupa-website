// IA-30 — reading her Aprobaciones and answering them. The rows are `approvals/{id}` (platform spec 05 §3): she reads her own
// (rules: `accountKey == uid`, behind the `approvalsRead` flag); nobody writes them from a browser. Approving and rejecting are
// the gateway's human-only `approval.approve` / `approval.reject`, which re-check the connection, the version and the expiry.
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { call as gatewayCall, newIdempotencyKey, FAILED, type Result } from '@/app/features/inmobiliaria/services/membershipService'
import { parseApproval, type Approval } from './approvalsModel'

const ID = /^[A-Za-z0-9_-]{1,128}$/
const PENDING_MAX = 50
const DECIDED_MAX = 20

const read = (snap: { docs: { id: string; data: () => unknown }[] }): Approval[] =>
  snap.docs.map((d) => parseApproval(d.id, d.data())).filter((a): a is Approval => a !== null)

/** Waiting first (newest request first), then what was decided: the two queries the composite index allows. */
export async function fetchApprovals(uid: string): Promise<Approval[]> {
  if (!ID.test(uid)) throw new Error('fetchApprovals needs the signed-in person')
  const col = collection(db, 'approvals')
  const [pending, decided] = await Promise.all([
    getDocs(query(col, where('accountKey', '==', uid), where('status', '==', 'pending'), orderBy('createdAt', 'desc'), limit(PENDING_MAX))),
    getDocs(query(col, where('accountKey', '==', uid), where('status', 'in', ['approved', 'rejected', 'expired', 'stale', 'failed']), orderBy('createdAt', 'desc'), limit(DECIDED_MAX))),
  ])
  return [...read(pending), ...read(decided)]
}

/** One of hers; someone else's (or none) is null, never an error that says it exists. */
export async function fetchApproval(uid: string, id: string): Promise<Approval | null> {
  if (!ID.test(uid) || !ID.test(id)) return null
  try {
    const snap = await getDoc(doc(db, 'approvals', id))
    if (!snap.exists()) return null
    const data = snap.data()
    if (!data || (data as { accountKey?: unknown }).accountKey !== uid) return null
    return parseApproval(snap.id, data)
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'permission-denied') return null
    throw e
  }
}

export type Outcome = { ok: true } | { ok: false; code: string; message: string }

/** The same key sent again is the same request (a retry after a lost answer never approves twice). */
export async function decideApproval(uid: string, id: string, decision: 'approve' | 'reject', idempotencyKey: string): Promise<Outcome> {
  if (!ID.test(uid) || !ID.test(id) || idempotencyKey.length < 16) return { ok: false, code: 'invalid', message: FAILED }
  let out: Result<{ data: Record<string, unknown> }>
  try {
    out = await gatewayCall({ command: `approval.${decision}`, accountKey: uid, target: { kind: 'approval', id }, args: {}, idempotencyKey })
  } catch {
    return { ok: false, code: 'error', message: FAILED }
  }
  return out.ok ? { ok: true } : { ok: false, code: out.code, message: out.message }
}

export { newIdempotencyKey }
