// DISC-36b — «Recibo» of a payment: the server's getPaymentReceipt (it asks Stripe for the buyer's own invoice or receipt).
// A refusal is told apart only by what the page does next: «none» hides the link; anything else says «try later» in our Spanish.
import { getFunctions, httpsCallable } from 'firebase/functions'
import type { Payment } from '@/types/boost'

export const RECEIPT_WORDS = {
  later: 'No pudimos abrir el recibo ahora. Inténtalo en unos minutos.',
} as const

export interface ReceiptRefusal extends Error { kind: 'none' | 'unavailable' }

/** The server said this payment has no receipt for the caller (none stored, or not hers): the link is not shown. */
export function receiptRefusal(err: unknown): ReceiptRefusal {
  const reason = String((err as { details?: { reason?: unknown } } | null)?.details?.reason ?? '')
  const kind: ReceiptRefusal['kind'] = reason === 'noReceipt' || reason === 'notFound' ? 'none' : 'unavailable'
  return Object.assign(new Error(kind === 'none' ? 'no receipt' : RECEIPT_WORDS.later), { kind })
}

/** A paid payment (or one since refunded) can have a receipt; a failed or unpaid one cannot. */
export const hasReceipt = (p: Pick<Payment, 'status'>): boolean => p.status === 'completed' || p.status === 'refunded'

export async function fetchReceiptUrl(paymentId: string): Promise<string> {
  const callable = httpsCallable<{ paymentId: string; client: { app: 'web' } }, { url?: unknown }>(
    getFunctions(undefined, 'southamerica-east1'), 'getPaymentReceipt',
  )
  let url: unknown
  try {
    const res = await callable({ paymentId, client: { app: 'web' } })
    url = res.data?.url
  } catch (err) {
    throw receiptRefusal(err)
  }
  if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url)) throw receiptRefusal(null)
  return url
}
