// F-06 on the website — Quitar and Restaurar through the command gateway, and
// the person's own Papelera.
//
// `runCommand` (oqupa/functions/index.js → lib/gateway/commands/papelera.js)
// answers every request with an object, refusals included: {status:
// 'refused', refusal: {code, message}}, the message Spanish and safe to show.
// Only an unexpected failure throws; it reads as code 'error'.
//
//   listing.delete   target the listing, no args, the version on screen.
//                    Answers {status:'applied', trashId, restorableUntil, …}.
//   listing.restore  target {kind:'trash', id: trashId}, no args.
//                    Answers {status:'applied', listing:{id, status:'deactivated'}}.
//
// The Papelera read is the one query the rules allow (firestore.rules
// `match /trash/{trashId}`: accountKey == uid, behind the `papeleraRead` rules
// flag), on the composite index trash: accountKey ASC, deletedAt DESC.
//
// Firestore and the app's Firebase setup are imported lazily: Mis propiedades'
// cards import this module for Quitar, and a card must not start Firebase.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { trashFromDoc, type TrashEntry } from '../lib/trashDisplay'

export { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export const REMOVE_FAILED = 'No pudimos quitar la publicación. Vuelve a intentarlo.'
export const RESTORE_FAILED = 'No pudimos restaurar la publicación. Vuelve a intentarlo.'
export const TRASH_PAGE_SIZE = 50

export type GatewayFailure = { ok: false; code: string; message: string }
export type RemoveResult = { ok: true; trashId: string | null } | GatewayFailure
export type RestoreResult = { ok: true; listingId: string | null } | GatewayFailure

interface GatewayResponse {
  status?: unknown
  trashId?: unknown
  listing?: { id?: unknown } | null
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

/** Quitar: the listing leaves; Oqupa keeps it 30 days in Papelera (ADR-081). */
export async function removeListing({ listingId, uid, expectedVersion, idempotencyKey }: {
  listingId: string
  uid: string
  expectedVersion: number
  idempotencyKey: string
}): Promise<RemoveResult> {
  const r = await send({
    command: 'listing.delete',
    accountKey: uid,
    target: { kind: 'listing', id: listingId },
    args: {},
    expectedVersion,
    idempotencyKey,
  }, REMOVE_FAILED)
  if (!r.ok) return r
  return { ok: true, trashId: typeof r.data.trashId === 'string' && r.data.trashId ? r.data.trashId : null }
}

/** Restaurar (and the toast's Deshacer): back to Mis propiedades, desactivada. */
export async function restoreTrashEntry({ trashId, uid, idempotencyKey }: {
  trashId: string
  uid: string
  idempotencyKey: string
}): Promise<RestoreResult> {
  const r = await send({
    command: 'listing.restore',
    accountKey: uid,
    target: { kind: 'trash', id: trashId },
    args: {},
    idempotencyKey,
  }, RESTORE_FAILED)
  if (!r.ok) return r
  const id = r.data.listing?.id
  return { ok: true, listingId: typeof id === 'string' && id ? id : null }
}

/** The person's own entries, newest first (restored and expired ones included). */
export async function fetchMyTrash(uid: string): Promise<TrashEntry[]> {
  if (!uid) throw new Error('fetchMyTrash needs the signed-in person')
  const [{ collection, getDocs, limit, orderBy, query, where }, { db }] = await Promise.all([
    import('firebase/firestore'),
    import('@/lib/firebase'),
  ])
  const q = query(
    collection(db, 'trash'),
    where('accountKey', '==', uid),
    orderBy('deletedAt', 'desc'),
    limit(TRASH_PAGE_SIZE),
  )
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => trashFromDoc(d.id, d.data(), uid))
    .filter((e): e is TrashEntry => e !== null)
}
