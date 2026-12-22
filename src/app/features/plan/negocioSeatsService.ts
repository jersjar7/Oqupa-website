// PAY-03 — the website's half of changing the places of a Negocio plan, and of opening Stripe's own page
// (platform spec 03 §6.7). Two callables on the server; this file only sends and reads. The Plan page (PLN-01) and
// Equipo's places card (NEG-28) are the screens that use it; none is built here.
//
//   previewSeats  → what changing to `seats` would cost (prorated amount, new monthly price, the date); writes nothing
//   setSeats      → more places: now, prorated by Stripe; fewer: at the period end, no credit. The same number as
//                   today changes nothing, even while a reduction waits. `requestId` is one per click.
//   cancelReduction → drops the reduction waiting for the period end, on purpose (no charge, no credit)
//   openStripePage→ the card page or the cancel confirmation of Stripe; nothing else (the hosted portal cannot edit a
//                   two-price subscription)
//
// The places the page shows come from the plan document that Stripe's events write, never from these answers: the
// answer only says what was asked and when it starts. Server messages are Spanish and safe; everything else reads
// as the generic line.
import { getFunctions, httpsCallable } from 'firebase/functions'

export const GENERIC_ERROR = 'No pudimos cambiar el plan. Vuelve a intentarlo.'

export interface SeatsPreview {
  status: 'preview' | 'unchanged'
  /** Places the plan has today. */
  seats: number
  target: number
  /** What the next invoice adds for the days that remain (0 for fewer places), in US$ cents, IGV included. */
  prorationCents: number
  /** The whole monthly price with `target` places, in US$ cents, IGV included. */
  monthlyCents: number
  /** The next charge, in ms; null when unknown. */
  renewsAt: number | null
  /** When fewer places start (ms), null for more. */
  effectiveAt: number | null
  /** The fewest places allowed (those in use plus those held for an invitation). */
  minimum: number
}

export interface SeatsChange {
  status: 'increased' | 'scheduled' | 'kept' | 'unchanged'
  seats: number
  seatsNext: number | null
  effectiveAt: number | null
}

export interface Failure {
  ok: false
  /** The server's reason (e.g. seats_in_use, plan_ending, payment_pending, no_subscription, unavailable) or 'error'. */
  reason: string
  message: string
  /** For seats_in_use: the fewest places allowed. */
  minimum: number | null
}

export const fail = (e: unknown): Failure => {
  const err = e as { details?: { reason?: unknown; minimum?: unknown }; message?: unknown } | null
  const reason = typeof err?.details?.reason === 'string' ? err.details.reason : null
  if (!reason) return { ok: false, reason: 'error', message: GENERIC_ERROR, minimum: null }
  const message = typeof err?.message === 'string' && err.message ? err.message : GENERIC_ERROR
  const minimum = typeof err?.details?.minimum === 'number' ? err.details.minimum : null
  return { ok: false, reason, message, minimum }
}
export const generic = (): Failure => ({ ok: false, reason: 'error', message: GENERIC_ERROR, minimum: null })

export const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
export const callable = (name: string) => httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), name)

export function newSeatRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

export async function previewSeats({ inmId, seats }: { inmId: string; seats: number }): Promise<{ ok: true; data: SeatsPreview } | Failure> {
  try {
    const { data } = (await callable('manageNegocioSeats')({ action: 'preview', inmId, seats, client: { app: 'web' } })) as { data: Partial<SeatsPreview> | null }
    if (!data || (data.status !== 'preview' && data.status !== 'unchanged') || !num(data.seats) || !num(data.target) || !num(data.prorationCents) || !num(data.monthlyCents)) return generic()
    return {
      ok: true,
      data: {
        status: data.status,
        seats: data.seats as number,
        target: data.target as number,
        prorationCents: data.prorationCents as number,
        monthlyCents: data.monthlyCents as number,
        renewsAt: num(data.renewsAt) ? (data.renewsAt as number) : null,
        effectiveAt: num(data.effectiveAt) ? (data.effectiveAt as number) : null,
        minimum: num(data.minimum) ? (data.minimum as number) : 1,
      },
    }
  } catch (e) {
    return fail(e)
  }
}

export async function setSeats({ inmId, seats, requestId }: { inmId: string; seats: number; requestId: string }): Promise<{ ok: true; data: SeatsChange } | Failure> {
  try {
    const { data } = (await callable('manageNegocioSeats')({ action: 'set', inmId, seats, requestId, client: { app: 'web' } })) as { data: Partial<SeatsChange> | null }
    const ok = data && (data.status === 'increased' || data.status === 'scheduled' || data.status === 'kept' || data.status === 'unchanged') && num(data.seats)
    if (!ok) return generic()
    return {
      ok: true,
      data: {
        status: data.status as SeatsChange['status'],
        seats: data.seats as number,
        seatsNext: num(data.seatsNext) ? (data.seatsNext as number) : null,
        effectiveAt: num(data.effectiveAt) ? (data.effectiveAt as number) : null,
      },
    }
  } catch (e) {
    return fail(e)
  }
}

export async function cancelReduction({ inmId, requestId }: { inmId: string; requestId: string }): Promise<{ ok: true; data: SeatsChange } | Failure> {
  try {
    const { data } = (await callable('manageNegocioSeats')({ action: 'cancelReduction', inmId, requestId, client: { app: 'web' } })) as { data: Partial<SeatsChange> | null }
    if (!data || (data.status !== 'kept' && data.status !== 'unchanged') || !num(data.seats)) return generic()
    return { ok: true, data: { status: data.status, seats: data.seats as number, seatsNext: null, effectiveAt: null } }
  } catch (e) {
    return fail(e)
  }
}

/** Only an address on stripe.com is ever handed back to be opened. */
export const isStripeUrl = (u: unknown): u is string => {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && (url.hostname === 'billing.stripe.com' || url.hostname.endsWith('.stripe.com'))
  } catch {
    return false
  }
}

export async function openStripePage({ inmId, flow }: { inmId: string; flow: 'card' | 'cancel' }): Promise<{ ok: true; url: string } | Failure> {
  try {
    const { data } = (await callable('createNegocioPortalSession')({ inmId, flow, client: { app: 'web' } })) as { data: { url?: unknown } | null }
    return data && isStripeUrl(data.url) ? { ok: true, url: data.url } : generic()
  } catch (e) {
    return fail(e)
  }
}
