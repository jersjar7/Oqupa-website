// LST-04 — an asesor (or a relative) publishing someone else's house declares
// she has the owner's written authorisation, optionally with a private copy.
//
// The PERSONAL path (the older wizard): the box on the Precio step, the copy
// uploaded to Firebase Storage (never R2), and, after the listing is written,
// the callable `declareListingAuthorisation`. The COMPANY path (PUB-21,
// /publicar): the same box and copy, the copy in the inmobiliaria's folder,
// declared inside `listing.create` (publicar/publishAs.ts). Server:
// oqupa/functions/lib/listing-authorisation.js; rules: storage.rules
// `listingAuthorisations`.
//
// Everything is behind the `listingAuthorisation` switch (config/capabilities,
// off on production). Off: the wizard is exactly what it was.
import type { ListingRole } from '@/types/enums'

/** The server's switch name (LISTING_AUTHORISATION_CAPABILITY). */
export const LISTING_AUTHORISATION_SWITCH = 'listingAuthorisation'

/** The rules refuse anything larger. */
export const AUTHORISATION_MAX_BYTES = 10 * 1024 * 1024

/** The words of the box (concept web w2 `w-pub4-agent`; the app says the same). */
export const AUTHORISATION_WORDS = {
  tick: 'Declaro que tengo la autorización escrita del dueño para publicar esta propiedad',
  under: 'Oqupa no la revisa ni la publica. La muestras si el dueño u Oqupa la piden.',
  attach: 'Adjuntarla',
  optional: '(opcional)',
  remove: 'Quitar',
  badFile: 'Adjunta un PDF o una foto de hasta 10 MB.',
  hint: 'Marca la casilla para publicar',
  uploadFailed: 'No pudimos adjuntar la autorización. Súbela otra vez.',
} as const

/** What the file picker offers (the rules check the real type). */
export const AUTHORISATION_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif'

const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
}

// Labels some browsers and systems give a PDF or a JPEG (or no label at all):
// the extension decides, and the upload is sent with the standard type.
const READ_BY_EXTENSION = ['application/octet-stream', 'application/x-pdf', 'image/jpg']

const NOT_OWNER: readonly string[] = ['realtor', 'relative']

/** True when the Precio step shows the box and PUBLICAR waits for the tick. */
export function needsAuthorisation({ switchOn, isEditMode, role }: {
  switchOn: boolean
  isEditMode: boolean
  role: ListingRole | ''
}): boolean {
  return switchOn && !isEditMode && NOT_OWNER.includes(role)
}

/**
 * The content type to upload with, or null when the file is not a PDF or a
 * photo. A browser that gives no type (HEIC on many computers) is read by
 * the extension, as are the non-standard labels application/x-pdf and
 * image/jpg; any other declared type that is not allowed is refused.
 */
export function authorisationContentType(file: Pick<File, 'name' | 'type'>): string | null {
  if (file.type && TYPES.includes(file.type)) return file.type
  if (file.type && !READ_BY_EXTENSION.includes(file.type)) return null
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return TYPE_BY_EXTENSION[ext] ?? null
}

export type AuthorisationFileProblem = 'wrong-type' | 'too-big' | 'empty'

export function authorisationFileProblem(file: Pick<File, 'name' | 'type' | 'size'>): AuthorisationFileProblem | null {
  if (!authorisationContentType(file)) return 'wrong-type'
  if (file.size <= 0) return 'empty'
  if (file.size > AUTHORISATION_MAX_BYTES) return 'too-big'
  return null
}

/** The original name with every character outside [A-Za-z0-9._-] replaced by `_`. */
export function safeAuthorisationName(name: string): string {
  const safe = name.replace(/[^A-Za-z0-9._-]/g, '_')
  return safe || 'archivo'
}

const MAX_SEGMENT = 140

/** The independent's folder; a member's copy goes in her inmobiliaria's (PUB-21). */
export const PERSONAL_ACCOUNT = 'personal'

// The server's segment rule (listing-authorisation.js SEGMENT_RE).
const ACCOUNT_RE = /^[A-Za-z0-9_-]{1,128}$/

/**
 * listingAuthorisations/{account}/{uid}/{now}-{safeName}, where account is
 * 'personal' or the inmobiliaria's id (the server and storage.rules check it
 * names the declarer's own account). The last segment is at most 140
 * characters (the rules' and the server's limit), cut from the name's middle
 * so its extension survives. The timestamp prefix means it can never be `.`
 * or `..`, and two uploads never share a name.
 */
export function authorisationPath({ uid, name, now, account = PERSONAL_ACCOUNT }: {
  uid: string
  name: string
  now: number
  account?: string
}): string {
  if (!ACCOUNT_RE.test(account)) throw new Error('authorisation: bad account')
  const prefix = `${now}-`
  const room = MAX_SEGMENT - prefix.length
  let safe = safeAuthorisationName(name)
  if (safe.length > room) {
    const dot = safe.lastIndexOf('.')
    const ext = dot > 0 && safe.length - dot <= 10 ? safe.slice(dot) : ''
    safe = safe.slice(0, room - ext.length) + ext
  }
  return `listingAuthorisations/${account}/${uid}/${prefix}${safe}`
}
