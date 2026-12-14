// ACC-03 on the website — the two server calls behind "Crear mi inmobiliaria".
//
//   lookupRuc   (ACC-04, oqupa/functions) {warm: true} when the screen opens,
//               fire and forget; then {ruc} once per distinct valid RUC.
//               Answers found / not_found / invalid / unavailable. Throws
//               resource-exhausted (a Spanish sentence, shown as is) and
//               unauthenticated.
//   runCommand  inmobiliaria.create (ACC-03), target the person themself.
//               Answers {status:'applied', inmId, name} or {status:'refused',
//               refusal:{code, message, reason?}, claim?}; reasons NEG-11
//               adds: slug, slug_taken, districts. The message is
//               Spanish and safe to show. A thrown error or timeout is retried
//               with the SAME idempotency key.
//
// Neither function throws to the screen: every outcome is a typed answer.
import { getFunctions, httpsCallable } from 'firebase/functions'

export { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export const CREATE_FAILED = 'No pudimos crear la inmobiliaria. Vuelve a intentarlo.'
export const SIGNED_OUT = 'Inicia sesión para continuar.'

const REGION = 'southamerica-east1'

export type UnavailableReason = 'off' | 'phone_required' | 'not_ready' | 'error' | 'stale' | 'limit' | 'signed_out'
const SERVER_UNAVAILABLE = new Set<UnavailableReason>(['off', 'phone_required', 'not_ready', 'error', 'stale'])
export type InvalidReason = 'format' | 'prefix' | 'check_digit'
const INVALID_REASONS = new Set<InvalidReason>(['format', 'prefix', 'check_digit'])

export type RucLookup =
  | {
    state: 'found'
    ruc: string
    legalName: string
    estado: string
    condicion: string
    active: boolean
    habido: boolean
    goodStanding: boolean
  }
  | { state: 'not_found' }
  | { state: 'invalid'; reason: InvalidReason }
  /** `message` only for limit (the server's sentence) and signed_out. */
  | { state: 'unavailable'; reason: UnavailableReason; message?: string }

export interface Claim {
  name: string
  logoKey: string | null
  verified: boolean
}

export type CreateResult =
  | { ok: true; inmId: string | null; name: string }
  | {
    ok: false
    /** No definite answer came back: retry with the same idempotency key. */
    thrown: boolean
    code: string
    reason: string | null
    message: string
    claim: Claim | null
  }

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const errorCode = (err: unknown): string => {
  const c = (err as { code?: unknown } | null)?.code
  return typeof c === 'string' ? c.replace(/^functions\//, '') : ''
}

const lookupCallable = () => httpsCallable<unknown, Record<string, unknown> | null>(getFunctions(undefined, REGION), 'lookupRuc')

/** Wakes lookupRuc while the person types. Never fails. */
export async function warmRucLookup(): Promise<void> {
  try {
    await lookupCallable()({ warm: true })
  } catch {
    // A cold start later is the only cost.
  }
}

export async function lookupRuc(ruc: string): Promise<RucLookup> {
  let data: Record<string, unknown> | null | undefined
  try {
    ;({ data } = await lookupCallable()({ ruc }))
  } catch (err) {
    const code = errorCode(err)
    if (code === 'resource-exhausted') {
      const message = err instanceof Error ? err.message.trim() : ''
      return message ? { state: 'unavailable', reason: 'limit', message } : { state: 'unavailable', reason: 'limit' }
    }
    if (code === 'unauthenticated') return { state: 'unavailable', reason: 'signed_out', message: SIGNED_OUT }
    return { state: 'unavailable', reason: 'error' }
  }
  switch (data?.state) {
    case 'found': {
      const legalName = text(data.legalName).trim()
      if (!legalName) return { state: 'unavailable', reason: 'error' }
      return {
        state: 'found',
        ruc: text(data.ruc) || ruc,
        legalName,
        estado: text(data.estado),
        condicion: text(data.condicion),
        active: data.active === true,
        habido: data.habido === true,
        goodStanding: data.goodStanding === true,
      }
    }
    case 'not_found':
      return { state: 'not_found' }
    case 'invalid': {
      const reason = data.reason as InvalidReason
      return { state: 'invalid', reason: INVALID_REASONS.has(reason) ? reason : 'format' }
    }
    case 'unavailable': {
      const reason = data.reason as UnavailableReason
      return { state: 'unavailable', reason: SERVER_UNAVAILABLE.has(reason) ? reason : 'error' }
    }
    default:
      return { state: 'unavailable', reason: 'error' }
  }
}

function claimFrom(raw: unknown): Claim | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  const name = text(c.name).trim()
  if (!name) return null
  return { name, logoKey: text(c.logoKey) || null, verified: c.verified === true }
}

interface GatewayResponse {
  status?: unknown
  inmId?: unknown
  name?: unknown
  refusal?: { code?: unknown; message?: unknown; reason?: unknown } | null
  claim?: unknown
}

/**
 * Crear inmobiliaria: the person becomes its administrator. NEG-11 adds the
 * page address and the districts (codes from the official list); without
 * them the envelope is ACC-03's {ruc, name}.
 */
export async function createInmobiliaria({ uid, ruc, name, idempotencyKey, slug, districts }: {
  uid: string
  ruc: string
  name: string
  idempotencyKey: string
  slug?: string
  districts?: readonly string[]
}): Promise<CreateResult> {
  const publicName = name.trim()
  const failed = { ok: false as const, thrown: true, code: 'error', reason: null, message: CREATE_FAILED, claim: null }
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, REGION), 'runCommand')
  let data: GatewayResponse | undefined
  try {
    ;({ data } = await call({
      command: 'inmobiliaria.create',
      accountKey: uid,
      target: { kind: 'user', id: uid },
      args: {
        ruc,
        name: publicName,
        ...(slug !== undefined ? { slug } : {}),
        ...(districts !== undefined ? { districts: [...districts] } : {}),
      },
      idempotencyKey,
      client: { app: 'web' },
    }))
  } catch {
    return failed
  }
  if (data?.status === 'applied') {
    return { ok: true, inmId: text(data.inmId) || null, name: text(data.name).trim() || publicName }
  }
  if (data?.status === 'refused') {
    const reason = text(data.refusal?.reason) || null
    return {
      ok: false,
      thrown: false,
      code: text(data.refusal?.code) || 'invalid',
      reason,
      message: text(data.refusal?.message) || CREATE_FAILED,
      claim: reason === 'ruc_taken' ? claimFrom(data.claim) : null,
    }
  }
  return failed
}
