// LST-04 — the two network steps of the personal declaration: the private
// copy into Firebase Storage (before publishing), and the callable after the
// listing is written. Firebase is imported lazily so the wizard does not pull
// the Storage SDK in for the (many) people who never see the box.
//
// A declaration is remembered in this browser (localStorage, per account)
// before it is sent and forgotten once the server has it, so one lost to two
// failures or to the tab closing mid-call is sent again, silently, the next
// time the person opens Mi panel or the publish page.
import { authorisationContentType, authorisationPath, AUTHORISATION_WORDS } from './listingAuthorisation'

/** Each call waits at most this long; the wizard's bar is waiting on it. */
const CALL_TIMEOUT_MS = 15_000
/** An upload that has not finished by then is cancelled and reported. */
export const UPLOAD_TIMEOUT_MS = 60_000
/** A pending declaration older than this is given up. */
const PENDING_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

/**
 * Uploads the chosen copy and returns its full Storage path (the `fileKey`).
 * Throws when it could not be stored in time: the wizard then does not publish.
 */
export async function uploadAuthorisation({ uid, file, now = Date.now, timeoutMs = UPLOAD_TIMEOUT_MS, account }: {
  uid: string
  file: File
  now?: () => number
  timeoutMs?: number
  /** PUB-21: a member's inmobiliaria id; left out, the personal folder. */
  account?: string
}): Promise<string> {
  const contentType = authorisationContentType(file)
  if (!contentType) throw new Error('authorisation: not a PDF or a photo')
  const [{ ref, uploadBytesResumable }, { storage }] = await Promise.all([import('firebase/storage'), import('@/lib/firebase')])
  const path = authorisationPath({ uid, name: file.name, now: now(), ...(account ? { account } : {}) })
  const task = uploadBytesResumable(ref(storage, path), file, { contentType })
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      task,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          task.cancel()
          reject(new Error('authorisation: upload timed out'))
        }, timeoutMs)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
  return path
}

export interface PendingDeclaration {
  listingId: string
  fileKey?: string
  /** When it was first saved (ms). */
  at: number
}

const pendingKey = (uid: string) => `oqupa:lst04-pending-declarations:${uid}`

function readPending(uid: string): PendingDeclaration[] {
  try {
    const raw = JSON.parse(localStorage.getItem(pendingKey(uid)) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw.filter((p): p is PendingDeclaration =>
      !!p && typeof p.listingId === 'string' && typeof p.at === 'number' &&
      (p.fileKey === undefined || typeof p.fileKey === 'string'))
  } catch {
    return []
  }
}

function writePending(uid: string, list: PendingDeclaration[]) {
  try {
    if (list.length) localStorage.setItem(pendingKey(uid), JSON.stringify(list))
    else localStorage.removeItem(pendingKey(uid))
  } catch {
    // Private mode or full storage: the declaration is simply not remembered.
  }
}

function rememberPending(uid: string, entry: PendingDeclaration) {
  writePending(uid, [...readPending(uid).filter((p) => p.listingId !== entry.listingId), entry])
}

function forgetPending(uid: string, listingId: string) {
  writePending(uid, readPending(uid).filter((p) => p.listingId !== listingId))
}

/** Tests and the retry: what this browser still has to send for this account. */
export function pendingDeclarations(uid: string): PendingDeclaration[] {
  return readPending(uid)
}

/**
 * - `declared`: the server has it (or already had it).
 * - `bad-file`: the server could not read the copy — forget the uploaded key.
 * - `refused`: a final answer (not hers, gone, owner listing…): not retried.
 * - `failed`: the network or the server failed: kept to be sent again.
 */
export type DeclareOutcome = 'declared' | 'bad-file' | 'refused' | 'failed'

const RETRYABLE = new Set(['unavailable', 'deadline-exceeded', 'internal', 'unknown', 'resource-exhausted', 'aborted', 'cancelled'])

function classify(err: unknown): DeclareOutcome {
  const e = err as { code?: unknown; message?: unknown } | null
  const code = typeof e?.code === 'string' ? e.code.replace(/^functions\//, '') : ''
  if (code === 'invalid-argument' && e?.message === AUTHORISATION_WORDS.uploadFailed) return 'bad-file'
  if (!code || RETRYABLE.has(code)) return 'failed'
  return 'refused'
}

async function callOnce(data: { listingId: string; fileKey?: string }): Promise<DeclareOutcome> {
  try {
    const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
    const call = httpsCallable<typeof data, { declared?: boolean; already?: boolean }>(
      functions, 'declareListingAuthorisation', { timeout: CALL_TIMEOUT_MS },
    )
    const res = await call(data)
    return res.data?.declared === true ? 'declared' : 'failed'
  } catch (err) {
    return classify(err)
  }
}

/**
 * Records the declaration on a listing that was just published. The listing
 * is already live, so this never throws: one failure is retried at once; what
 * is still unsent stays remembered for a later silent retry. `{already: true}`
 * counts as done. If the server cannot read the copy, the declaration (the
 * tick) is still recorded without it, and `bad-file` tells the caller to
 * forget the uploaded key.
 */
export async function declareAuthorisationAfterPublish({ uid, listingId, fileKey, now = Date.now }: {
  uid: string
  listingId: string
  fileKey?: string
  now?: () => number
}): Promise<DeclareOutcome> {
  const entry: PendingDeclaration = { listingId, ...(fileKey ? { fileKey } : {}), at: now() }
  rememberPending(uid, entry)
  const outcome = await sendDeclaration(uid, entry)
  if (outcome === 'failed') console.warn('LST-04: the authorisation could not be declared yet for listing', listingId)
  return outcome
}

async function sendDeclaration(uid: string, entry: PendingDeclaration): Promise<DeclareOutcome> {
  const data = entry.fileKey ? { listingId: entry.listingId, fileKey: entry.fileKey } : { listingId: entry.listingId }
  let outcome = await callOnce(data)
  if (outcome === 'failed') outcome = await callOnce(data)
  if (outcome === 'bad-file') {
    // The tick still stands: declare it without the copy.
    const without = await callOnce({ listingId: entry.listingId })
    if (without === 'failed') {
      writePending(uid, [...readPending(uid).filter((p) => p.listingId !== entry.listingId), { listingId: entry.listingId, at: entry.at }])
    } else {
      forgetPending(uid, entry.listingId)
    }
    return 'bad-file'
  }
  if (outcome !== 'failed') forgetPending(uid, entry.listingId)
  return outcome
}

let retrying: Promise<void> | null = null

/** Sends, silently, every declaration this browser still holds for this account. */
export function retryPendingDeclarations(uid: string, now: () => number = Date.now): Promise<void> {
  if (retrying) return retrying
  retrying = (async () => {
    try {
      const fresh = readPending(uid).filter((p) => now() - p.at < PENDING_MAX_AGE_MS)
      writePending(uid, fresh)
      for (const entry of fresh) await sendDeclaration(uid, entry)
    } finally {
      retrying = null
    }
  })()
  return retrying
}
