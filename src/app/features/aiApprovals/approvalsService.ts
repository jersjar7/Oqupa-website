// IA-30 — reading her Aprobaciones and answering them. The rows are `approvals/{id}` (platform spec 05 §3): she reads her own
// (rules: `accountKey == uid`, behind the `approvalsRead` flag); nobody writes them from a browser. Approving and rejecting are
// the gateway's human-only `approval.approve` / `approval.reject`, which re-check the connection, the version and the expiry.
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { call as gatewayCall, newIdempotencyKey, FAILED, type Result } from '@/app/features/inmobiliaria/services/membershipService'
import { MANY_MAX, parseApproval, type Approval } from './approvalsModel'

const ID = /^[A-Za-z0-9_-]{1,128}$/
const PENDING_MAX = 50
const DECIDED_MAX = 20

const read = (snap: { docs: { id: string; data: () => unknown }[] }): Approval[] =>
  snap.docs.map((d) => parseApproval(d.id, d.data())).filter((a): a is Approval => a !== null)

/**
 * Waiting first (newest request first), then what was decided: the two queries the composite index allows.
 * An asesor of an inmobiliaria also gets the waiting ones she asked on its listings (IA-30b; rules: `inmId` + `uid`, behind
 * `companyListingsRead`). Those never block her own: a refusal on that read leaves her personal list as it is.
 */
export async function fetchApprovals(uid: string, inmId?: string | null): Promise<Approval[]> {
  if (!ID.test(uid)) throw new Error('fetchApprovals needs the signed-in person')
  const col = collection(db, 'approvals')
  const company: Promise<Approval[]> = inmId && ID.test(inmId)
    ? getDocs(query(col, where('inmId', '==', inmId), where('uid', '==', uid), where('status', '==', 'pending'), limit(PENDING_MAX)))
      .then(read).catch(() => [])
    : Promise.resolve([])
  const [pending, decided, theirs] = await Promise.all([
    getDocs(query(col, where('accountKey', '==', uid), where('status', '==', 'pending'), orderBy('createdAt', 'desc'), limit(PENDING_MAX))),
    getDocs(query(col, where('accountKey', '==', uid), where('status', 'in', ['approved', 'rejected', 'expired', 'stale', 'failed']), orderBy('createdAt', 'desc'), limit(DECIDED_MAX))),
    company,
  ])
  const waiting = [...read(pending), ...theirs].sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0))
  return [...waiting, ...read(decided)]
}

/** One of hers; someone else's (or none) is null, never an error that says it exists. */
export async function fetchApproval(uid: string, id: string): Promise<Approval | null> {
  if (!ID.test(uid) || !ID.test(id)) return null
  try {
    const snap = await getDoc(doc(db, 'approvals', id))
    if (!snap.exists()) return null
    const data = snap.data() as { accountKey?: unknown; uid?: unknown; inmId?: unknown } | undefined
    // Hers: her own account's, or one she asked on a company listing (the rules open only those two).
    if (!data || (data.accountKey !== uid && !(data.uid === uid && typeof data.inmId === 'string'))) return null
    return parseApproval(snap.id, data)
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'permission-denied') return null
    throw e
  }
}

export type Outcome = { ok: true } | { ok: false; code: string; message: string }

/** The same key sent again is the same request (a retry after a lost answer never approves twice). */
export async function decideApproval(uid: string, id: string, decision: 'approve' | 'reject', idempotencyKey: string, accountKey: string = uid): Promise<Outcome> {
  if (!ID.test(uid) || !ID.test(id) || !ID.test(accountKey) || idempotencyKey.length < 16) return { ok: false, code: 'invalid', message: FAILED }
  let out: Result<{ data: Record<string, unknown> }>
  try {
    out = await gatewayCall({ command: `approval.${decision}`, accountKey, target: { kind: 'approval', id }, args: {}, idempotencyKey })
  } catch {
    return { ok: false, code: 'error', message: FAILED }
  }
  return out.ok ? { ok: true } : { ok: false, code: out.code, message: out.message }
}

/**
 * IA-30b: «Aprobar los N cambios» — ONE command, all or none (the server applies every one or takes back the ones it applied).
 * The same key sent again is the same request.
 */
export async function approveMany(uid: string, ids: string[], idempotencyKey: string, accountKey: string = uid): Promise<Outcome> {
  if (!ID.test(uid) || !ID.test(accountKey) || idempotencyKey.length < 16 || ids.length < 2 || ids.length > MANY_MAX || ids.some((i) => !ID.test(i)) || new Set(ids).size !== ids.length) {
    return { ok: false, code: 'invalid', message: FAILED }
  }
  let out: Result<{ data: Record<string, unknown> }>
  try {
    out = await gatewayCall({ command: 'approval.approveMany', accountKey, target: { kind: 'approval', id: 'mine' }, args: { approvalIds: ids }, idempotencyKey })
  } catch {
    return { ok: false, code: 'error', message: FAILED }
  }
  return out.ok ? { ok: true } : { ok: false, code: out.code, message: out.message }
}

export { newIdempotencyKey }
