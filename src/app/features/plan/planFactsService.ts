// PLN-01b — the website's half of the two server actions the drawn Plan page needs (platform spec 03 §6.17 addendum), both on
// `manageNegocioSeats`:
//   readPlanFacts → the plan's own figures in any live state (also while it is ending, when every preview refuses), the card
//                   on file (brand and last four) and this plan's payments with Stripe's own address for the receipt
//   keepPlan      → SEGUIR CON NEGOCIO: takes back a scheduled cancellation, once per click (`requestId`)
// Nothing from the answer is trusted beyond its shape: a card with odd fields is no card, and an address that is not on
// stripe.com is no link. Failures read as the generic Spanish line.
import { callable, fail, generic, num, isStripeUrl, type Failure } from './negocioSeatsService'

export interface PlanCard { brand: string; last4: string }

export interface PlanInvoice {
  id: string
  createdMs: number
  periodStartMs: number
  periodEndMs: number
  amountCents: number
  status: string
  includesAsistente: boolean
  /** ASI-18: set when the charge is only la asistente's days (bought mid-month): how many asesores. */
  asistenteUnits?: number
  pdfUrl: string | null
  hostedUrl: string | null
  number: string | null
  currency: string
}

export interface PlanFacts {
  state: 'active' | 'past_due'
  /** false when the system ends the plan (closing, no titular) or a payment is pending: SEGUIR CON NEGOCIO would be refused. */
  keepable: boolean
  seats: number
  negocioCents: number
  asistenteCents: number | null
  totalCents: number
  ending: boolean
  /** The next charge (ms). */
  renewsAt: number | null
  /** The plan's last day while it is ending (ms). */
  endsAt: number | null
  card: PlanCard | null
  /** null when the payments could not be read. */
  invoices: PlanInvoice[] | null
  /** NEG-32 (H1): while a payment is pending, when Stripe tries the card again (ms); null when none is scheduled. */
  retryAt: number | null
  /** ASI-19 (J51): while a payment is pending, the day the 14 days of retries end (ms) — la asistente answers until then; null when unknown. */
  graceUntil: number | null
  /** NEG-32 (H1): the charge that was rejected, by its figures only (it has no receipt and no link); null when none. */
  rejected: RejectedCharge | null
}

export interface RejectedCharge {
  id: string
  createdMs: number
  periodStartMs: number
  periodEndMs: number
  amountCents: number
  includesAsistente: boolean
}

const link = (v: unknown): string | null => (isStripeUrl(v) ? v : null)
const nn = (v: unknown): number | null => (num(v) ? (v as number) : null)

function cardOf(v: unknown): PlanCard | null {
  const c = v as { brand?: unknown; last4?: unknown } | null
  if (!c || typeof c.brand !== 'string' || !/^[a-z][a-z_]{1,19}$/.test(c.brand) || typeof c.last4 !== 'string' || !/^\d{4}$/.test(c.last4)) return null
  return { brand: c.brand, last4: c.last4 }
}

function invoiceOf(v: unknown): PlanInvoice | null {
  const i = v as Record<string, unknown> | null
  if (!i || typeof i.id !== 'string' || !i.id || !num(i.createdMs) || !num(i.amountCents) || typeof i.status !== 'string') return null
  return {
    id: i.id,
    number: typeof i.number === 'string' ? i.number : null,
    createdMs: i.createdMs as number,
    periodStartMs: nn(i.periodStartMs) ?? (i.createdMs as number),
    periodEndMs: nn(i.periodEndMs) ?? (i.createdMs as number),
    amountCents: i.amountCents as number,
    currency: typeof i.currency === 'string' ? i.currency : 'usd',
    status: i.status,
    includesAsistente: i.includesAsistente === true,
    ...(num(i.asistenteUnits) && (i.asistenteUnits as number) > 0 ? { asistenteUnits: i.asistenteUnits as number } : {}),
    pdfUrl: link(i.pdfUrl),
    hostedUrl: link(i.hostedUrl),
  }
}

function rejectedOf(v: unknown): RejectedCharge | null {
  const r = v as Record<string, unknown> | null
  if (!r || typeof r.id !== 'string' || !r.id || !num(r.createdMs) || !num(r.amountCents)) return null
  return {
    id: r.id,
    createdMs: r.createdMs as number,
    periodStartMs: nn(r.periodStartMs) ?? (r.createdMs as number),
    periodEndMs: nn(r.periodEndMs) ?? (r.createdMs as number),
    amountCents: r.amountCents as number,
    includesAsistente: r.includesAsistente === true,
  }
}

export async function readPlanFacts({ inmId }: { inmId: string }): Promise<{ ok: true; data: PlanFacts } | Failure> {
  try {
    const { data } = (await callable('manageNegocioSeats')({ action: 'plan', inmId, client: { app: 'web' } })) as { data: Record<string, unknown> | null }
    if (!data || data.status !== 'ok' || !num(data.seats) || !num(data.negocioCents) || !num(data.totalCents) || typeof data.ending !== 'boolean') return generic()
    return {
      ok: true,
      data: {
        state: data.state === 'past_due' ? 'past_due' : 'active',
        keepable: data.keepable !== false,
        seats: data.seats as number,
        negocioCents: data.negocioCents as number,
        asistenteCents: nn(data.asistenteCents),
        totalCents: data.totalCents as number,
        ending: data.ending,
        renewsAt: nn(data.renewsAt),
        endsAt: nn(data.endsAt),
        card: cardOf(data.card),
        invoices: Array.isArray(data.invoices) ? data.invoices.map(invoiceOf).filter((x): x is PlanInvoice => x !== null) : null,
        retryAt: nn(data.retryAt),
        graceUntil: nn(data.graceUntil),
        rejected: rejectedOf(data.rejected),
      },
    }
  } catch (e) {
    return fail(e)
  }
}

export interface KeepResult { status: 'kept' | 'unchanged'; renewsAt: number | null }

export async function keepPlan({ inmId, requestId }: { inmId: string; requestId: string }): Promise<{ ok: true; data: KeepResult } | Failure> {
  try {
    const { data } = (await callable('manageNegocioSeats')({ action: 'keepPlan', inmId, requestId, client: { app: 'web' } })) as { data: Record<string, unknown> | null }
    if (!data || (data.status !== 'kept' && data.status !== 'unchanged')) return generic()
    return { ok: true, data: { status: data.status, renewsAt: nn(data.renewsAt) } }
  } catch (e) {
    return fail(e)
  }
}
