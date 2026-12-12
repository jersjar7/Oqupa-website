// NEG-05, the sender's half — making a report, switching it off, and the
// person's own list.
//
// `runCommand` (oqupa/functions/lib/gateway/commands/owner-report.js) answers
// every request with an object, refusals included: {status: 'refused',
// refusal: {code, message}}, the message Spanish and safe to show. Only an
// unexpected failure throws; it reads as code 'error'.
//
//   ownerReport.create      target the listing; args {ownerName?, include, period}.
//                           Answers {status:'applied', reportId, path, senderKey}.
//   ownerReport.setEnabled  target {kind:'ownerReport', id}; args {enabled};
//                           expectedVersion required.
//
// Both behind the `ownerReports` server switch. The list is the one query the
// rules allow (firestore.rules `match /ownerReports/{reportId}`: accountKey ==
// uid, behind the `ownerReportsRead` rules flag), on the composite index
// ownerReports: accountKey ASC, createdAt DESC.
//
// Firestore and the app's Firebase setup are imported lazily, as Papelera's.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { reportFromDoc, type Include, type Period, type SentReport } from './sender'

export { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export const CREATE_FAILED = 'No pudimos crear el informe. Vuelve a intentarlo.'
export const SWITCH_FAILED = 'No pudimos cambiar el informe. Vuelve a intentarlo.'
export const REPORTS_PAGE_SIZE = 100

export type GatewayFailure = { ok: false; code: string; message: string }
export type CreateResult = { ok: true; reportId: string; path: string; senderKey: string | null } | GatewayFailure
export type SwitchResult = { ok: true; version: number | null } | GatewayFailure

interface GatewayResponse {
  status?: unknown
  reportId?: unknown
  path?: unknown
  senderKey?: unknown
  version?: unknown
  refusal?: { code?: unknown; message?: unknown } | null
}

async function send(envelope: object, fallback: string): Promise<{ ok: true; data: GatewayResponse } | GatewayFailure> {
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
  let data: GatewayResponse | undefined
  try {
    ;({ data } = await call({ ...envelope, client: { app: 'web' } }))
  } catch {
    return { ok: false, code: 'error', message: fallback }
  }
  if (data?.status === 'applied') return { ok: true, data }
  if (data?.status === 'refused') {
    const code = typeof data.refusal?.code === 'string' ? data.refusal.code : 'invalid'
    const message = typeof data.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : fallback
    return { ok: false, code, message }
  }
  return { ok: false, code: 'error', message: fallback }
}

const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/** A new report for one listing: the link the owner gets. */
export async function createOwnerReport({ uid, listingId, ownerName, include, period, idempotencyKey }: {
  uid: string
  listingId: string
  ownerName: string | null
  include: Include
  period: Period
  idempotencyKey: string
}): Promise<CreateResult> {
  const name = ownerName?.trim() ?? ''
  const r = await send({
    command: 'ownerReport.create',
    accountKey: uid,
    target: { kind: 'listing', id: listingId },
    args: { ...(name ? { ownerName: name } : {}), include: { ...include }, period },
    idempotencyKey,
  }, CREATE_FAILED)
  if (!r.ok) return r
  const reportId = text(r.data.reportId)
  const path = text(r.data.path)
  if (!reportId || !path) return { ok: false, code: 'error', message: CREATE_FAILED }
  return { ok: true, reportId, path, senderKey: text(r.data.senderKey) }
}

/** The switch per report: off = the owner's page says it is no longer available. */
export async function setOwnerReportEnabled({ uid, reportId, enabled, expectedVersion, idempotencyKey }: {
  uid: string
  reportId: string
  enabled: boolean
  expectedVersion: number
  idempotencyKey: string
}): Promise<SwitchResult> {
  const r = await send({
    command: 'ownerReport.setEnabled',
    accountKey: uid,
    target: { kind: 'ownerReport', id: reportId },
    args: { enabled },
    expectedVersion,
    idempotencyKey,
  }, SWITCH_FAILED)
  if (!r.ok) return r
  return { ok: true, version: Number.isInteger(r.data.version) ? (r.data.version as number) : null }
}

/** The person's own reports, newest first ("Tus informes"). */
export async function fetchMyOwnerReports(uid: string): Promise<SentReport[]> {
  if (!uid) throw new Error('fetchMyOwnerReports needs the signed-in person')
  const [{ collection, getDocs, limit, orderBy, query, where }, { db }] = await Promise.all([
    import('firebase/firestore'),
    import('@/lib/firebase'),
  ])
  const q = query(
    collection(db, 'ownerReports'),
    where('accountKey', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(REPORTS_PAGE_SIZE),
  )
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => reportFromDoc(d.id, d.data()))
    .filter((r): r is SentReport => r !== null)
}
