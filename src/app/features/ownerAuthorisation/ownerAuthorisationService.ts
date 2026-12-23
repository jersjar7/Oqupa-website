// LST-10b — the page's three network steps: read what the page shows, put the file in Firebase Storage (private,
// never the R2 CDN), and tell the server it is there. The server decides everything (who may, the switch, the
// real type of the bytes); this only carries the answers. Only the server's known Spanish sentences are shown.
import { authorisationContentType } from '@/app/features/listings/authorisation/listingAuthorisation'
import { AUTH_WORDS } from './ownerAuthorisationWords'

/** The rules and the server refuse anything larger (7 MB: the team's copy travels as base64). */
export const OWNER_AUTH_MAX_BYTES = 7 * 1000 * 1000
export const OWNER_AUTH_PATH = '/autorizacion'
export const OWNER_AUTH_SWITCH = 'ownerAuthorisation'

const CALL_TIMEOUT_MS = 15_000
const UPLOAD_TIMEOUT_MS = 60_000

export interface PageHouse {
  removed: boolean
  placeDe: string
  title: string
  address: string | null
  photoKey: string | null
}
export type PageState =
  | { status: 'missing' }
  | ({ status: 'ready'; slot: number | null } & PageHouse)
  | ({ status: 'already' } & PageHouse)
  | ({ status: 'sent'; sentAt: number | null; name: string } & PageHouse)

export type FileProblem = 'wrong-type' | 'too-big' | 'empty'

export function fileProblem(file: Pick<File, 'name' | 'type' | 'size'>): FileProblem | null {
  if (!authorisationContentType(file)) return 'wrong-type'
  if (file.size <= 0) return 'empty'
  if (file.size > OWNER_AUTH_MAX_BYTES) return 'too-big'
  return null
}

export const fileKind = (file: Pick<File, 'name' | 'type'>): 'pdf' | 'photo' => (authorisationContentType(file) === 'application/pdf' ? 'pdf' : 'photo')

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

function house(d: Record<string, unknown>): PageHouse | null {
  if (typeof d.title !== 'string' || typeof d.placeDe !== 'string') return null
  return {
    removed: d.removed === true,
    placeDe: d.placeDe,
    title: d.title,
    address: typeof d.address === 'string' ? d.address : null,
    photoKey: typeof d.photoKey === 'string' ? d.photoKey : null,
  }
}

/** What the page shows. A failed read is `null` (the page says it could not load, never «missing»). */
export async function readPage(listingId: string): Promise<PageState | null> {
  try {
    const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
    const { data } = await httpsCallable<unknown, unknown>(functions, 'getOwnerAuthorisation', { timeout: CALL_TIMEOUT_MS })({ listingId })
    if (!isObj(data)) return null
    if (data.status === 'missing') return { status: 'missing' }
    const h = house(data)
    if (!h) return null
    if (data.status === 'ready') return { status: 'ready', slot: typeof data.slot === 'number' ? data.slot : null, ...h }
    if (data.status === 'already') return { status: 'already', ...h }
    if (data.status === 'sent' && typeof data.name === 'string') {
      return { status: 'sent', sentAt: typeof data.sentAt === 'number' ? data.sentAt : null, name: data.name, ...h }
    }
    return null
  } catch {
    return null
  }
}

export const slotPath = (listingId: string, uid: string, slot: number) => `ownerAuthorisations/${listingId}/${uid}-${slot}`

/** Puts the chosen file in her slot. Throws when it could not be stored in time. */
export async function uploadFile({ listingId, uid, slot, file }: { listingId: string; uid: string; slot: number; file: File }): Promise<void> {
  const contentType = authorisationContentType(file)
  if (!contentType) throw new Error('owner-authorisation: not a PDF or a photo')
  const [{ ref, uploadBytesResumable }, { storage }] = await Promise.all([import('firebase/storage'), import('@/lib/firebase')])
  const task = uploadBytesResumable(ref(storage, slotPath(listingId, uid, slot)), file, { contentType })
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      task,
      new Promise((_, reject) => {
        timer = setTimeout(() => { task.cancel(); reject(new Error('owner-authorisation: upload timed out')) }, UPLOAD_TIMEOUT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export type SubmitResult =
  | { ok: true; sentAt: number | null; name: string }
  | { ok: true; already: true }
  | { ok: false; message: string }

const KNOWN = new Set<string>([AUTH_WORDS.badType, AUTH_WORDS.tooBig])

/** Tells the server the file is in her slot; it looks at the bytes and records it. */
export async function submitFile({ listingId, slot, name }: { listingId: string; slot: number; name: string }): Promise<SubmitResult> {
  try {
    const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
    const { data } = await httpsCallable<unknown, unknown>(functions, 'submitOwnerAuthorisation', { timeout: CALL_TIMEOUT_MS })({ listingId, slot, name })
    if (isObj(data) && data.status === 'already') return { ok: true, already: true }
    if (isObj(data) && data.status === 'sent') {
      return { ok: true, sentAt: typeof data.sentAt === 'number' ? data.sentAt : null, name: typeof data.name === 'string' ? data.name : name }
    }
    return { ok: false, message: AUTH_WORDS.failed }
  } catch (e) {
    const raw = (e as { message?: unknown } | null)?.message
    // The SDK adds the HTTP status to the server's sentence («… [400]»): take it off before matching.
    const said = typeof raw === 'string' ? raw.replace(/\s*\[\d{3}\]$/, '') : ''
    return { ok: false, message: KNOWN.has(said) ? said : AUTH_WORDS.failed }
  }
}
