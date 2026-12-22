// @vitest-environment jsdom
// DISC-36b — the «Recibo PDF» call: the server's getPaymentReceipt, the website only; its refusals told apart, never shown raw.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn(), callable: vi.fn(), fns: vi.fn() }))
vi.mock('firebase/functions', () => ({
  getFunctions: (...a: unknown[]) => h.fns(...a),
  httpsCallable: (...a: unknown[]) => { h.callable(...a); return h.call },
}))

import { fetchReceiptUrl, receiptRefusal, hasReceipt } from '../paymentReceipt'

beforeEach(() => { h.call.mockReset(); h.callable.mockReset(); h.fns.mockReset() })

describe('fetchReceiptUrl', () => {
  it('asks getPaymentReceipt in the Sao Paulo region as the website and returns the address', async () => {
    h.call.mockResolvedValue({ data: { url: 'https://pay.stripe.com/x', kind: 'receipt' } })
    expect(await fetchReceiptUrl('p1')).toBe('https://pay.stripe.com/x')
    expect(h.fns).toHaveBeenCalledWith(undefined, 'southamerica-east1')
    expect(h.callable).toHaveBeenCalledWith(undefined, 'getPaymentReceipt')
    expect(h.call).toHaveBeenCalledWith({ paymentId: 'p1', client: { app: 'web' } })
  })
  it('an answer that is not an https address is a refusal, never opened', async () => {
    for (const url of ['javascript:alert(1)', 'http://x.test', '', undefined, 5]) {
      h.call.mockResolvedValueOnce({ data: { url } })
      await expect(fetchReceiptUrl('p1')).rejects.toMatchObject({ kind: 'unavailable' })
    }
  })
  it('keeps the server\'s refusal for the caller', async () => {
    h.call.mockRejectedValue(Object.assign(new Error('Este pago no tiene recibo.'), { code: 'functions/failed-precondition', details: { reason: 'noReceipt' } }))
    await expect(fetchReceiptUrl('p1')).rejects.toMatchObject({ kind: 'none' })
  })
})

describe('receiptRefusal', () => {
  const err = (reason?: string, code = 'functions/failed-precondition') => Object.assign(new Error('x'), { code, details: reason ? { reason } : undefined })
  it('noReceipt and notFound mean there is none: hide the link', () => {
    expect(receiptRefusal(err('noReceipt')).kind).toBe('none')
    expect(receiptRefusal(err('notFound', 'functions/not-found')).kind).toBe('none')
  })
  it('anything else is "try again later", in our Spanish only', () => {
    for (const e of [err('unavailable', 'functions/unavailable'), err(undefined, 'functions/internal'), new Error('Network down sk_live_1'), 'boom', null]) {
      const r = receiptRefusal(e)
      expect(r.kind).toBe('unavailable')
      expect(r.message).toBe('No pudimos abrir el recibo ahora. Inténtalo en unos minutos.')
    }
  })
})

describe('hasReceipt', () => {
  it('only a paid or refunded payment can have one', () => {
    expect(hasReceipt({ status: 'completed' } as never)).toBe(true)
    expect(hasReceipt({ status: 'refunded' } as never)).toBe(true)
    for (const s of ['failed', 'pending', 'expired', 'cancelled']) expect(hasReceipt({ status: s } as never)).toBe(false)
  })
})
