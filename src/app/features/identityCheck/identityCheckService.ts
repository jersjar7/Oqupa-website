// NEG-44 — the three identity-check callables (ACC-11, spec 20): startIdentityCheck, getIdentityCheck,
// requestIdentityReview. The server decides everything (who may be checked, the switch, the limits); this only
// carries the answers. Nothing here touches a photo: Didit's own page takes them. Only the server's known Spanish
// sentences are ever shown; anything else is the generic line.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { CONSENT_TEXT_VERSION, GENERIC_ERROR } from './identityWords'

const REGION = 'southamerica-east1'

// The server's own sentences (identity-checks.js MESSAGES). Fixed here: nothing else it says can reach the screen.
const KNOWN = new Set([
  'Inicia sesión.',
  'Esta verificación aún no está disponible.',
  'Revisa tu nombre y tu DNI, y acepta la autorización.',
  'El texto de la autorización cambió. Vuelve a abrir la pantalla.',
  'No podemos confirmar esto con tu cuenta.',
  'Ya hiciste varios intentos. Escríbenos a admin@oqupa.com.',
  'No pudimos iniciar la verificación. Inténtalo en unos minutos.',
  'No encontramos esa verificación.',
  'Tu identidad ya está confirmada.',
  'Estamos preparando tu verificación. Espera un momento.',
  'Ya no puedes pedir una revisión de esta verificación.',
  'No pudimos completar el pedido. Intenta de nuevo.',
])
export const ALREADY_CONFIRMED = 'Tu identidad ya está confirmada.'

export type Failure = { ok: false; message: string; already: boolean }

function failure(e: unknown): Failure {
  const raw = (e as { message?: unknown } | null)?.message
  // The SDK adds the HTTP status to the server's sentence («… [400]»): take it off before matching.
  const m = typeof raw === 'string' ? raw.replace(/\s*\[\d{3}\]$/, '') : ''
  const message = KNOWN.has(m) ? m : GENERIC_ERROR
  return { ok: false, message, already: message === ALREADY_CONFIRMED }
}

/** Didit's link opens only when it is https and on Didit's own domain (it is shown as a QR and opened in a tab). */
export const isHttpsUrl = (u: unknown): u is string => {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && !url.username && !url.password && (url.hostname === 'didit.me' || url.hostname.endsWith('.didit.me'))
  } catch { return false }
}

export type StartResult = { ok: true; checkId: string; url: string } | Failure

export async function startInmobiliariaCheck(input: { inmId: string; fullName: string; dni: string; agreed: boolean }): Promise<StartResult> {
  // The tick is the person's own: never sent as true on its own.
  if (input.agreed !== true) return failure({ message: 'Revisa tu nombre y tu DNI, y acepta la autorización.' })
  try {
    const call = httpsCallable<unknown, { checkId?: unknown; url?: unknown }>(getFunctions(undefined, REGION), 'startIdentityCheck')
    const { data } = await call({
      purpose: 'inmobiliaria_creator',
      subjectId: input.inmId,
      fullName: input.fullName,
      dni: input.dni,
      consent: true,
      textVersion: CONSENT_TEXT_VERSION,
    })
    if (data && typeof data.checkId === 'string' && data.checkId && isHttpsUrl(data.url)) return { ok: true, checkId: data.checkId, url: data.url }
    return failure(null)
  } catch (e) {
    return failure(e)
  }
}

async function startCheckFor(purpose: 'owner_takedown' | 'owner_house', subjectId: string, input: { fullName: string; dni: string; agreed: boolean }): Promise<StartResult> {
  if (input.agreed !== true) return failure({ message: 'Revisa tu nombre y tu DNI, y acepta la autorización.' })
  try {
    const call = httpsCallable<unknown, { checkId?: unknown; url?: unknown }>(getFunctions(undefined, REGION), 'startIdentityCheck')
    const { data } = await call({
      purpose,
      subjectId,
      fullName: input.fullName,
      dni: input.dni,
      consent: true,
      textVersion: CONSENT_TEXT_VERSION,
    })
    if (data && typeof data.checkId === 'string' && data.checkId && isHttpsUrl(data.url)) return { ok: true, checkId: data.checkId, url: data.url }
    return failure(null)
  } catch (e) {
    return failure(e)
  }
}

/** DISC-27: the owner who pressed «Es mi propiedad» is checked for the listing she claimed (purpose owner_takedown). */
export function startOwnerTakedownCheck(input: { listingId: string; fullName: string; dni: string; agreed: boolean }): Promise<StartResult> {
  return startCheckFor('owner_takedown', input.listingId, input)
}

/** PUB-41: the owner who published on a shared house is checked for the house (purpose owner_house). */
export function startOwnerHouseCheck(input: { houseId: string; fullName: string; dni: string; agreed: boolean }): Promise<StartResult> {
  return startCheckFor('owner_house', input.houseId, input)
}

export interface CheckState {
  state: string
  final: boolean
  outcome: string | null
  reviewRequested: boolean
  canRequestReview: boolean
}
export type CheckResult = ({ ok: true } & CheckState) | Failure

export async function readCheck(checkId: string): Promise<CheckResult> {
  try {
    const call = httpsCallable<unknown, Partial<CheckState>>(getFunctions(undefined, REGION), 'getIdentityCheck')
    const { data } = await call({ checkId })
    if (!data || typeof data.state !== 'string') return failure(null)
    return {
      ok: true,
      state: data.state,
      final: data.final === true,
      outcome: typeof data.outcome === 'string' ? data.outcome : null,
      reviewRequested: data.reviewRequested === true,
      canRequestReview: data.canRequestReview === true,
    }
  } catch (e) {
    return failure(e)
  }
}

export async function askForReview(checkId: string): Promise<{ ok: true } | Failure> {
  try {
    const call = httpsCallable<unknown, { status?: unknown }>(getFunctions(undefined, REGION), 'requestIdentityReview')
    await call({ checkId })
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

/** Which drawn screen a check's answer is. `waiting` = keep asking. */
export type Screen = 'waiting' | 'ok' | 'fail' | 'failFinal' | 'review'

export function screenFor(c: CheckState): Screen {
  if (c.outcome === 'approved' || c.state === 'approved') return 'ok'
  if (c.reviewRequested) return 'review'
  if (c.canRequestReview) return 'fail'
  if (c.final || c.state === 'declined' || c.state === 'void') return 'failFinal'
  return 'waiting'
}
