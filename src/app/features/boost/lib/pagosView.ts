// DISC-36 — what Pagos draws for each payment (C6 w-x-payments, C7 w-x-refund, L103 m-w-payments): its own currency,
// the soles line beside a US$ amount, the words of the status, the deadline and the refusals in our Spanish.
// Pure; no React. The server decides every refund (refundBoostPayment: 24 or 48 hours, own payment, listing still there);
// nothing here grants one — it only decides when the button is worth showing.
import type { Payment } from '@/types/boost'
import { formatApproxSoles } from '@/lib/fxRate'
import { paymentStatusDisplay, refundErrorMessage, refundWindowHoursOf, type StatusTone } from './paymentDisplay'

export const isUsd = (p: Payment): boolean => String(p.currency).toUpperCase() === 'USD'

/** A checkout that was opened and never paid (still open, expired, cancelled) is not a payment she made, so it is not in her history. */
export const shownInPagos = (p: Payment): boolean => p.status !== 'expired' && p.status !== 'cancelled' && p.status !== 'pending'

/** «US$ 4.99» for a dollar payment, «S/. 29.90» for an older soles one (never converted). */
export function amountText(p: Payment): string {
  return `${isUsd(p) ? 'US$' : 'S/.'} ${p.amount.toFixed(2)}`
}

/** «aprox. S/. 18.70» under a dollar amount; null for soles rows and when there is no usable rate. */
export function approxLine(p: Payment, rate: number | null | undefined): string | null {
  if (!isUsd(p)) return null
  return formatApproxSoles(Math.round(p.amount * 100), rate)
}

const DAYS: Record<string, number> = { sevenDays: 7, fifteenDays: 15, thirtyDays: 30, destacarUsd30: 30 }

/** «Destacar 30 días» */
export function conceptTitle(p: Payment): string {
  const days = DAYS[String(p.boostTier)]
  return days ? `Destacar ${days} días` : 'Destacar'
}

/** «Tarjeta», «Apple Pay» … — the stored method; the card's brand and last digits are not kept. */
export function methodLabel(method: string): string {
  switch (method) {
    case 'apple_pay': return 'Apple Pay'
    case 'google_pay': return 'Google Pay'
    case 'link': return 'Link'
    default: return 'Tarjeta'
  }
}

/** «tu tarjeta», «tu Apple Pay» — where the money goes back to. */
export function methodTo(method: string): string {
  switch (method) {
    case 'apple_pay': return 'tu Apple Pay'
    case 'google_pay': return 'tu Google Pay'
    case 'link': return 'tu cuenta de Link'
    default: return 'tu tarjeta'
  }
}

export interface PagoStatus { label: string; tone: StatusTone; detail?: string }

/** The drawn words: «Pagado» where the old page said «Completado»; a partial refund says how much, in the payment's own currency. */
export function pagoStatus(p: Payment): PagoStatus {
  const s = paymentStatusDisplay(p)
  if (p.status === 'completed' && p.partiallyRefunded) {
    return { ...s, detail: p.refundedAmount != null ? `Te devolvimos ${isUsd(p) ? 'US$' : 'S/.'} ${p.refundedAmount.toFixed(2)}` : undefined }
  }
  return s.label === 'Completado' ? { ...s, label: 'Pagado' } : s
}

const lima = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', ...o }).format(d)
const limaDay = (d: Date) => lima(d, { year: 'numeric', month: '2-digit', day: '2-digit' })
const clock = (d: Date) => lima(d, { hour: 'numeric', minute: '2-digit', hour12: false }).replace(/^0/, '')

/** «8 dic» (the year only for another year). The date of the purchase, as Lima reads it. */
export function shortDate(d: Date, now: Date = new Date()): string {
  const month = lima(d, { month: 'short' }).replace('.', '').toLowerCase()
  const day = lima(d, { day: 'numeric' })
  const sameYear = lima(d, { year: 'numeric' }) === lima(now, { year: 'numeric' })
  return sameYear ? `${day} ${month}` : `${day} ${month} ${lima(d, { year: 'numeric' })}`
}

/** Phone: «hoy, 9:12» for today, otherwise «12 nov». */
export function phoneDate(d: Date, now: Date = new Date()): string {
  return limaDay(d) === limaDay(now) ? `hoy, ${clock(d)}` : shortDate(d, now)
}

/** When the server stops accepting a refund for this payment. */
export function refundDeadline(p: Payment): Date | null {
  if (!p.completedAt) return null
  return new Date(p.completedAt.getTime() + refundWindowHoursOf(p) * 60 * 60 * 1000)
}

/** «Puedes pedir reembolso hasta pasado mañana, 9:12.» */
export function deadlineLine(p: Payment, now: Date = new Date()): string | null {
  const end = refundDeadline(p)
  if (!end) return null
  const days = Math.round((Date.parse(limaDay(end).split('/').reverse().join('-')) - Date.parse(limaDay(now).split('/').reverse().join('-'))) / 86400000)
  const when = days <= 0 ? 'hoy' : days === 1 ? 'mañana' : days === 2 ? 'pasado mañana' : shortDate(end, now)
  return `Puedes pedir reembolso hasta ${when}, ${clock(end)}.`
}

/**
 * The refusal of the server, in our own Spanish. The server's English text is only read to tell the reasons apart
 * (window over, property removed, already partly refunded) and is never shown.
 */
export function refusalMessage(err: unknown, p: Payment): string {
  const code = String((err as { code?: string } | null)?.code ?? '')
  const text = String((err as { message?: string } | null)?.message ?? '')
  if (code.endsWith('failed-precondition')) {
    if (/within \d+ hours/i.test(text)) return `Ya pasaron las ${refundWindowHoursOf(p)} horas para pedir el reembolso de este pago.`
    if (/removed/i.test(text)) return 'La propiedad de este pago ya no existe, y esas compras no se reembolsan.'
    if (/partly refunded/i.test(text)) return 'Este pago ya se reembolsó en parte. Escríbenos y lo revisamos.'
  }
  return refundErrorMessage(err)
}

export const REFUND_REASONS = [
  { value: 'sin_querer', title: 'Lo compré sin querer' },
  { value: 'vendida', title: 'Ya se vendió o alquiló' },
  { value: 'otro', title: 'Otro motivo' },
] as const
export type RefundReason = (typeof REFUND_REASONS)[number]['value']

export const PAGOS_WORDS = {
  title: 'Pagos',
  sub: 'Recibos y reembolsos de lo que pagaste en Oqupa.',
  note: 'Precios con IGV incluido. Se cobran en dólares; los soles son una referencia.',
  ask: 'Pedir reembolso',
  askButton: 'PEDIR REEMBOLSO',
  cancel: 'CANCELAR',
  why: '¿Por qué?',
  success: 'Reembolso procesado. Se quitaron de tu destacado los días de esta compra.',
} as const
