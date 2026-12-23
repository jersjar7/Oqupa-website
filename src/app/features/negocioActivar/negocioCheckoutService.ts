// NEG-28 — opens Stripe's page for Negocio (callable createNegocioCheckoutSession, PAY-02; spec 03 §6.5).
// The server decides who may buy (an active admin, from the website, none already subscribed); this only sends
// and reads. `seats` is the number of asesores on the screen; the wire carries the EXTRA ones.
// Only the known refusals show their Spanish line; everything else is the generic one.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { MAX_SEATS, MIN_SEATS } from './price'

export const GENERIC_CHECKOUT_ERROR = 'Algo salió mal. Vuelve a intentarlo.'

// The server's own words for each refusal (createNegocioCheckoutSession). The text is fixed here, not taken from the
// answer, so nothing else the server or Stripe says can ever be shown.
const MESSAGES: Record<string, string> = {
  unavailable: 'Esta opción todavía no está disponible.',
  invalid: 'Revisa los datos e inténtalo otra vez.',
  forbidden: 'Solo un administrador de la inmobiliaria puede contratar Negocio.',
  wrong_account: 'Solo un administrador de la inmobiliaria puede contratar Negocio.',
  already_subscribed: 'Esta inmobiliaria ya tiene Negocio.',
  // NEG-32: renewing with fewer places than the people who attend (the page keeps her above it; this is the server's backstop).
  seats_in_use: 'Tu equipo usa más lugares. Sube el número e inténtalo otra vez.',
}

export type CheckoutResult = { ok: true; url: string } | { ok: false; reason: string; message: string }

const isStripeUrl = (u: unknown): u is string => {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && (url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))
  } catch {
    return false
  }
}

const generic = (): CheckoutResult => ({ ok: false, reason: 'error', message: GENERIC_CHECKOUT_ERROR })

export async function startNegocioCheckout({ inmId, seats }: { inmId: string; seats: number }): Promise<CheckoutResult> {
  if (!Number.isInteger(seats) || seats < MIN_SEATS || seats > MAX_SEATS) {
    return { ok: false, reason: 'invalid', message: 'Revisa los datos e inténtalo otra vez.' }
  }
  try {
    const call = httpsCallable<unknown, { url?: unknown }>(getFunctions(undefined, 'southamerica-east1'), 'createNegocioCheckoutSession')
    const { data } = await call({ inmId, extraSeats: seats - 1, client: { app: 'web' } })
    return data && isStripeUrl(data.url) ? { ok: true, url: data.url } : generic()
  } catch (e) {
    const details = (e as { details?: { reason?: unknown; minimum?: unknown } } | null)?.details
    const reason = details?.reason
    // The server names the fewest places allowed; say the number when it is a whole one.
    if (reason === 'seats_in_use' && typeof details?.minimum === 'number' && Number.isInteger(details.minimum) && details.minimum > 0) {
      return { ok: false, reason, message: `Tu equipo usa ${details.minimum} lugares. Sube el número a ${details.minimum} o más e inténtalo otra vez.` }
    }
    return typeof reason === 'string' && Object.prototype.hasOwnProperty.call(MESSAGES, reason) ? { ok: false, reason, message: MESSAGES[reason]! } : generic()
  }
}

/** Opens Stripe's page in this tab. Its own function so a test can watch it. */
export const openCheckoutPage = (url: string): void => { window.location.assign(url) }
