// PUB-25 — opens Stripe's page for Destacar (callable createDestacarCheckoutSession, PAY-05; spec 03 §6.11).
// The server decides who may buy, whether the listing can be boosted, the cap of three and the RUC; this only sends
// and reads. The text of each refusal is fixed HERE (the same words as functions/lib/destacar-errors.js), keyed by the
// reason the server sends, so nothing else the server or Stripe says can ever be shown.
import { getFunctions, httpsCallable } from 'firebase/functions'

export const GENERIC_DESTACAR_ERROR = 'Algo salió mal. Vuelve a intentarlo.'

const CAP_PERSONAL = 'Ya tienes 3 propiedades destacadas a la vez, el máximo. Podrás destacar otra cuando termine una.'
const CAP_COMPANY = 'Tu inmobiliaria ya tiene 3 propiedades destacadas a la vez, el máximo. Podrás destacar otra cuando termine una.'

export const DESTACAR_MESSAGES: Record<string, string> = {
  unauthenticated: 'Inicia sesión para continuar.',
  unavailable: 'Esta opción todavía no está disponible.',
  invalid: 'Revisa los datos e inténtalo otra vez.',
  forbidden: 'Solo quien publicó la propiedad, o un administrador de su inmobiliaria, puede destacarla desde oqupa.com.',
  notFound: 'No encontramos esta propiedad.',
  notActive: 'Solo puedes destacar propiedades publicadas.',
  listingHeld: 'Esta propiedad no se puede destacar por ahora.',
  alreadyBoosted: 'Esta propiedad ya está destacada.',
  paymentInProgress: 'Ya tienes un pago en proceso para esta propiedad. Espera a que termine.',
  capFull: CAP_PERSONAL,
  rucInvalid: 'El RUC no es válido. Revisa los 11 números.',
  rucNotFound: 'No encontramos este RUC en SUNAT. Revisa el número.',
  rucNotActive: 'Ese RUC no está activo en la SUNAT.',
  rucUnavailable: 'No pudimos revisar el RUC ahora. Inténtalo en unos minutos.',
  internal: GENERIC_DESTACAR_ERROR,
}

export type DestacarCheckoutResult = { ok: true; url: string } | { ok: false; reason: string; message: string }

const isStripeUrl = (u: unknown): u is string => {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && (url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))
  } catch {
    return false
  }
}

const generic = (): DestacarCheckoutResult => ({ ok: false, reason: 'error', message: GENERIC_DESTACAR_ERROR })

export async function startDestacarCheckout({ listingId, buyerRuc }: { listingId: string; buyerRuc?: string }): Promise<DestacarCheckoutResult> {
  try {
    const call = httpsCallable<unknown, { url?: unknown }>(getFunctions(undefined, 'southamerica-east1'), 'createDestacarCheckoutSession')
    const { data } = await call({ listingId, ...(buyerRuc ? { buyerRuc } : {}), client: { app: 'web' }, refundTerms: 'full-24h' })
    return data && isStripeUrl(data.url) ? { ok: true, url: data.url } : generic()
  } catch (e) {
    const { details, message } = (e ?? {}) as { details?: { reason?: unknown }; message?: unknown }
    const reason = details?.reason
    if (typeof reason !== 'string' || !Object.prototype.hasOwnProperty.call(DESTACAR_MESSAGES, reason)) return generic()
    // The cap speaks differently for a company: recognised only by the server's exact sentence.
    const text = reason === 'capFull' && message === CAP_COMPANY ? CAP_COMPANY : DESTACAR_MESSAGES[reason]!
    return { ok: false, reason, message: text }
  }
}

/** Opens Stripe's page in this tab. Its own function so a test can watch it. */
export const openDestacarPage = (url: string): void => { window.location.assign(url) }

// The way back from Stripe carries no listing; the one being bought is remembered here for the trip.
const KEY = 'oqupa:destacar:listing'
export function rememberPendingDestacar(listingId: string): void {
  try { window.sessionStorage.setItem(KEY, listingId) } catch { /* private window: the return just lands on Mis propiedades */ }
}
export function readPendingDestacar(): string | null {
  try { return window.sessionStorage.getItem(KEY) } catch { return null }
}
export function clearPendingDestacar(): void {
  try { window.sessionStorage.removeItem(KEY) } catch { /* nothing to clear */ }
}
