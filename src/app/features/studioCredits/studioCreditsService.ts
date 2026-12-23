// STU-L2 — the calls behind Comprar créditos and Movimientos de créditos (callables createStudioCreditsCheckoutSession and
// getStudioCredits). The server decides who may buy, which packages exist and what they cost; this only sends and reads.
// Every refusal is shown in OUR words (studioCreditsWords), keyed by the reason the server sends.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { GENERIC_STUDIO_ERROR, STUDIO_MESSAGES } from './studioCreditsWords'

export interface Balance { total: number; included: number; purchased: number; renewsAtMs: number | null }
export interface CreditPackage { id: string; credits: number; priceUsdCents: number | null }
export type MovementKind = 'generation' | 'revision' | 'released' | 'reserved' | 'renewal' | 'expired' | 'purchase'
export type MovementFilter = 'used' | 'released' | 'buy' | 'expired'
export interface Movement {
  id: string
  kind: MovementKind
  filter: MovementFilter
  bucket: 'included' | 'purchased' | null
  credits: number
  detail: string | null
  atMs: number
}
export type PurchaseStatus = { status: 'confirming' | 'failed'; credits: number } | { status: 'done'; credits: number }

export type Refusal = { ok: false; reason: string; message: string }
export type Outcome<T> = ({ ok: true } & T) | Refusal

const call = <I, O>(name: string) => httpsCallable<I, O>(getFunctions(undefined, 'southamerica-east1'), name)

const generic = (): Refusal => ({ ok: false, reason: 'error', message: GENERIC_STUDIO_ERROR })

/** Maps whatever was thrown to a fixed Spanish sentence; an unknown reason is the generic one. */
export function refusalOf(e: unknown): Refusal {
  const reason = ((e ?? {}) as { details?: { reason?: unknown } }).details?.reason
  if (typeof reason !== 'string' || !Object.prototype.hasOwnProperty.call(STUDIO_MESSAGES, reason)) return generic()
  return { ok: false, reason, message: STUDIO_MESSAGES[reason]! }
}

export const isStripeUrl = (u: unknown): u is string => {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && (url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))
  } catch {
    return false
  }
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const asBalance = (b: unknown): Balance | null => {
  const x = b as Partial<Balance> | null | undefined
  if (!x || !isInt(x.total) || !isInt(x.included) || !isInt(x.purchased)) return null
  return { total: x.total, included: x.included, purchased: x.purchased, renewsAtMs: isInt(x.renewsAtMs) ? x.renewsAtMs : null }
}

export async function startStudioCreditsCheckout(args: { packageId: string; accountKey: string; requestId: string }): Promise<Outcome<{ url: string; paymentId: string | null }>> {
  try {
    const { data } = await call<unknown, { url?: unknown; paymentId?: unknown }>('createStudioCreditsCheckoutSession')({ ...args, client: { app: 'web' } })
    if (!data || !isStripeUrl(data.url)) return generic()
    return { ok: true, url: data.url, paymentId: typeof data.paymentId === 'string' ? data.paymentId : null }
  } catch (e) {
    return refusalOf(e)
  }
}

/** Opens Stripe's page in this tab. Its own function so a test can watch it. */
export const openStudioCreditsPage = (url: string): void => { window.location.assign(url) }

export async function readCatalog(accountKey: string): Promise<Outcome<{ packages: CreditPackage[]; balance: Balance | null }>> {
  try {
    const { data } = await call<unknown, { packages?: unknown; balance?: unknown }>('getStudioCredits')({ view: 'catalog', accountKey, client: { app: 'web' } })
    if (!data || !Array.isArray(data.packages)) return generic()
    const packages = (data.packages as Partial<CreditPackage>[])
      .filter((p) => typeof p?.id === 'string' && isInt(p.credits))
      .map((p) => ({ id: p.id as string, credits: p.credits as number, priceUsdCents: isInt(p.priceUsdCents) ? p.priceUsdCents : null }))
    return { ok: true, packages, balance: asBalance(data.balance) }
  } catch (e) {
    return refusalOf(e)
  }
}

export async function readMovements(accountKey: string): Promise<Outcome<{ rows: Movement[]; balance: Balance | null }>> {
  try {
    const { data } = await call<unknown, { rows?: unknown; balance?: unknown }>('getStudioCredits')({ view: 'movements', accountKey, client: { app: 'web' } })
    if (!data || !Array.isArray(data.rows)) return generic()
    const rows = (data.rows as Partial<Movement>[])
      .filter((r) => typeof r?.id === 'string' && isInt(r.credits) && isInt(r.atMs) && typeof r.kind === 'string' && typeof r.filter === 'string')
      .map((r) => ({
        id: r.id as string, kind: r.kind as MovementKind, filter: r.filter as MovementFilter,
        bucket: r.bucket === 'included' || r.bucket === 'purchased' ? r.bucket : null,
        credits: r.credits as number, detail: typeof r.detail === 'string' && r.detail ? r.detail : null, atMs: r.atMs as number,
      }))
    return { ok: true, rows, balance: asBalance(data.balance) }
  } catch (e) {
    return refusalOf(e)
  }
}

export async function readPurchase(accountKey: string, paymentId: string): Promise<Outcome<{ purchase: PurchaseStatus }>> {
  try {
    const { data } = await call<unknown, { status?: unknown; credits?: unknown }>('getStudioCredits')({ view: 'purchase', accountKey, paymentId, client: { app: 'web' } })
    const status = data?.status
    if (status !== 'confirming' && status !== 'done' && status !== 'failed') return generic()
    return { ok: true, purchase: { status, credits: isInt(data?.credits) ? (data!.credits as number) : 0 } }
  } catch (e) {
    return refusalOf(e)
  }
}
