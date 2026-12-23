/**
 * NEG-36 — «Para contactar» (concept F11) talks to the server through one callable, teamSales (oqupa/functions
 * lib/sales-offer.js; ADR-074). The Ventas area only: the server checks its own copy of the area list, logs every
 * opening and every send, and answers with no address, no RUC and no token. A row carries the creator's celular only
 * so WhatsApp can open; it is never printed.
 */
import { callOps } from '../opsApi'

export type SalesTab = 'new' | 'lapsed' | 'contacted'

/**
 * The email button's state, decided on the server:
 * none (Dejaron de pagar: WhatsApp only), send, resend (the first delivery failed), sent (one per agency),
 * opted-out (left «las ofertas de Oqupa»), no-email (the creator has no confirmed address).
 */
export type EmailState = 'none' | 'send' | 'resend' | 'sent' | 'opted-out' | 'no-email'

export type ReasonCode = 'created_page' | 'opened_checkout' | 'team' | 'payment_failed' | 'plan_ended'

export interface SalesRow {
  inmId: string
  name: string
  kind: 'inmobiliaria'
  /** Places shown on its page; null when unknown. */
  listings: number | null
  reason: { code: ReasonCode; n?: number }
  /** Since when it is on the list (ms), or null. */
  sinceMs: number | null
  tab: SalesTab
  /** The creator's celular as digits with the country code, for wa.me; null when there is none. */
  whatsapp: string | null
  email: EmailState
  contactedVia: Array<'whatsapp' | 'email'>
}

export interface SalesList {
  status: 'ok'
  truncated: boolean
  counts: Record<SalesTab, number>
  rows: SalesRow[]
  /** The server's `salesOffer` switch. */
  offerOn: boolean
  /** The server's clock, so «hace 3 días» is counted the same way it was measured. */
  nowMs: number
}

export type OfferOutcome = { status: 'queued' | 'resent' }

/** Codes whose message the server wrote for the team in Spanish. */
const SERVER_WORDS = ['failed-precondition', 'already-exists', 'not-found'] as const

export const salesApi = {
  list: () => callOps<SalesList>('teamSales', { action: 'list' }),
  /** The one Negocio offer email (F10). The server refuses a second one. */
  offer: (inmId: string) => callOps<OfferOutcome>('teamSales', { action: 'offer', inmId }, SERVER_WORDS),
  /** The team pressed WhatsApp: the agency moves to Ya contactadas. */
  whatsapp: (inmId: string) => callOps<{ status: 'ok' }>('teamSales', { action: 'whatsapp', inmId }, SERVER_WORDS),
}
