// DISC-27 — «Esta es mi propiedad»: the callable `claimOwnProperty` (LST-10, spec 02 §2.3.0). The server decides
// everything (the switch, which offers are hers, the five a day); this only carries the answer. It answers counts,
// never who else offers the house. Only the server's known Spanish sentences reach the screen.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { CLAIM_GENERIC } from './reportWhomWords'

const REGION = 'southamerica-east1'

// owner-claim.js MESSAGES, word for word.
const KNOWN = new Set([
  'Inicia sesión.',
  'Esta función todavía no está disponible.',
  'Revisa tu pedido e inténtalo de nuevo.',
  'No encontramos esta publicación.',
  'Ya hiciste varios pedidos hoy. Escríbenos a admin@oqupa.com.',
  CLAIM_GENERIC,
])

export type ClaimIdentity = 'needed' | 'confirmed' | 'review'
export type ClaimResult =
  | { ok: true; reviewing: number; authorised: number; identity: ClaimIdentity }
  | { ok: false; message: string }

const fail = (e: unknown): ClaimResult => {
  const raw = (e as { message?: unknown } | null)?.message
  const m = typeof raw === 'string' ? raw.replace(/\s*\[\d{3}\]$/, '') : ''
  return { ok: false, message: KNOWN.has(m) ? m : CLAIM_GENERIC }
}

/** `authorised` = the listing ids she marks as authorised; every other offer of the house (but her own) is claimed. */
export async function claimOwnProperty(input: { listingId: string; authorised: string[] }): Promise<ClaimResult> {
  try {
    const call = httpsCallable<unknown, { status?: unknown; reviewing?: unknown; authorised?: unknown; identity?: unknown }>(
      getFunctions(undefined, REGION), 'claimOwnProperty')
    const { data } = await call({ listingId: input.listingId, authorised: input.authorised })
    const identity = data?.identity
    if (identity !== 'needed' && identity !== 'confirmed' && identity !== 'review') return fail(null)
    return {
      ok: true,
      reviewing: typeof data.reviewing === 'number' ? data.reviewing : 0,
      authorised: typeof data.authorised === 'number' ? data.authorised : 0,
      identity,
    }
  } catch (e) {
    return fail(e)
  }
}
