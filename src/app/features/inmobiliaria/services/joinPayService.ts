// NEG-15d — the calls behind the join email's SUMAR button (callable manageJoinPay, lib/join-pay.js on the server):
// which answer the link is in, the payment for the one place (Stripe's page for a Gratis inmobiliaria; one place more
// on a running Negocio plan) and the follow-up when the page comes back from Stripe. The server decides everything
// (who may, whether the request still waits, who is accepted); this only sends and reads.
//
// Only the server's known refusals show a Spanish line, and that text is fixed here, never taken from the answer:
// nothing Stripe or the server writes can reach the screen. The browser is only ever sent to a stripe.com address.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { FAILED, newIdempotencyKey } from './membershipService'

export type JoinState = 'requested' | 'joined' | 'withdrawn' | 'declined' | 'expired' | 'none'
const STATES: readonly JoinState[] = ['requested', 'joined', 'withdrawn', 'declined', 'expired', 'none']

export type PayKind = 'add-place' | 'activate-negocio'

const MESSAGES: Record<string, string> = {
  unavailable: 'Esta opción todavía no está disponible.',
  invalid: 'Revisa los datos e inténtalo otra vez.',
  forbidden: 'Solo un administrador de la inmobiliaria puede contratar Negocio.',
  wrong_account: 'Solo un administrador de la inmobiliaria puede contratar Negocio.',
  already_subscribed: 'Esta inmobiliaria ya tiene Negocio.',
  no_subscription: 'Esta inmobiliaria no tiene Negocio activo.',
  payment_pending: 'Primero hay que resolver el pago pendiente.',
  plan_ending: 'El plan termina pronto: ya no se pueden hacer cambios.',
  busy: 'Hay otro cambio en curso. Inténtalo de nuevo en un momento.',
  request_gone: 'Este pedido ya no está esperando.',
}

export interface JoinRefusal { ok: false; reason: string; message: string; state: JoinState | null }
export type StartResult = { ok: true; status: 'checkout'; url: string } | { ok: true; status: 'accepted' | 'paid' } | JoinRefusal

const fn = () => httpsCallable<unknown, Record<string, unknown>>(getFunctions(undefined, 'southamerica-east1'), 'manageJoinPay')

const isStripeUrl = (u: unknown): u is string => {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && (url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))
  } catch {
    return false
  }
}

const generic = (): JoinRefusal => ({ ok: false, reason: 'error', message: FAILED, state: null })

function refusalOf(e: unknown): JoinRefusal {
  const d = (e as { details?: { reason?: unknown; state?: unknown } } | null)?.details
  const reason = d?.reason
  if (typeof reason !== 'string' || !Object.prototype.hasOwnProperty.call(MESSAGES, reason)) return generic()
  const state = typeof d?.state === 'string' && (STATES as readonly string[]).includes(d.state) ? (d.state as JoinState) : null
  return { ok: false, reason, message: MESSAGES[reason]!, state }
}

const base = (action: string, o: { inmId: string; asesorUid: string }) => ({ action, inmId: o.inmId, asesorUid: o.asesorUid, client: { app: 'web' } })

/** Which answer this link is in. Not known (an error) is `ok: false`: the page then says the request closed. */
export async function joinStatus(o: { inmId: string; asesorUid: string }): Promise<{ ok: true; state: JoinState; asesorName: string | null } | { ok: false }> {
  try {
    const { data } = await fn()(base('status', o))
    const state = data?.state
    if (typeof state !== 'string' || !(STATES as readonly string[]).includes(state)) return { ok: false }
    return { ok: true, state: state as JoinState, asesorName: typeof data.asesorName === 'string' ? data.asesorName : null }
  } catch {
    return { ok: false }
  }
}

/** The button: Stripe's page (Gratis) or one place more and he is accepted (Negocio). */
export async function startJoinPay(o: { inmId: string; asesorUid: string; kind: PayKind }): Promise<StartResult> {
  try {
    const { data } = await fn()({ ...base('start', o), kind: o.kind, requestId: newIdempotencyKey() })
    if (data?.status === 'checkout') return isStripeUrl(data.url) ? { ok: true, status: 'checkout', url: data.url } : generic()
    if (data?.status === 'accepted' || data?.status === 'paid') return { ok: true, status: data.status }
    return generic()
  } catch (e) {
    return refusalOf(e)
  }
}

/** Back from Stripe and he is not on the team yet: ask the server to finish what the payment started. */
export async function finishJoinPay(o: { inmId: string; asesorUid: string }): Promise<{ ok: true; status: string } | { ok: false }> {
  try {
    const { data } = await fn()(base('finish', o))
    return typeof data?.status === 'string' ? { ok: true, status: data.status } : { ok: false }
  } catch {
    return { ok: false }
  }
}

/** Opens Stripe's page in this tab. Its own function so a test can watch it. */
export const openStripePage = (url: string): void => { window.location.assign(url) }
