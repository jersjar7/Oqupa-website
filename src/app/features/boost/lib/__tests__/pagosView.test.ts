// DISC-36 — Pagos in US$: each row in its own currency, soles beside dollars only, our words for the server's refusals.
import { describe, it, expect } from 'vitest'
import type { Payment } from '@/types/boost'
import { shownInPagos, amountText, approxLine, conceptTitle, deadlineLine, methodLabel, pagoStatus, phoneDate, refusalMessage, shortDate, isUsd } from '../pagosView'

const HOUR = 3600_000
const now = new Date('2026-12-08T14:12:00Z') // 9:12 in Lima

function pay(over: Partial<Payment> = {}): Payment {
  return {
    id: 'p1', amount: 4.99, currency: 'USD', status: 'completed', provider: 'stripe', method: 'card', description: 'Destacar propiedad · 30 días',
    paymentPurpose: 'listingBoost', listingId: 'l1', boostTier: 'destacarUsd30' as Payment['boostTier'], userId: 'u', stripePaymentIntentId: 'pi',
    createdAt: now, updatedAt: now, completedAt: now, refundWindowHours: 48, ...over,
  }
}

describe('what the history lists', () => {
  it('leaves out checkouts that were never paid', () => {
    expect(shownInPagos(pay({ status: 'expired' }))).toBe(false)
    expect(shownInPagos(pay({ status: 'cancelled' }))).toBe(false)
    expect(shownInPagos(pay({ status: 'pending' }))).toBe(false)
    for (const status of ['completed', 'refunded', 'failed'] as const) expect(shownInPagos(pay({ status }))).toBe(true)
  })
})

describe('amounts, each in its own currency', () => {
  it('a dollar payment reads US$ and gets the soles line', () => {
    expect(isUsd(pay())).toBe(true)
    expect(amountText(pay())).toBe('US$ 4.99')
    expect(approxLine(pay(), 3.75)).toBe('aprox. S/. 18.70')
  })
  it('an older soles payment stays in soles and is never converted', () => {
    const s = pay({ currency: 'PEN', amount: 29.9, boostTier: 'thirtyDays' })
    expect(amountText(s)).toBe('S/. 29.90')
    expect(approxLine(s, 3.75)).toBeNull()
  })
  it('no usable rate means no soles line, never an invented one', () => {
    expect(approxLine(pay(), null)).toBeNull()
  })
})

describe('words of a row', () => {
  it('names the days of the boost, for the new and the old tiers', () => {
    expect(conceptTitle(pay())).toBe('Destacar 30 días')
    expect(conceptTitle(pay({ boostTier: 'sevenDays' }))).toBe('Destacar 7 días')
  })
  it('says Pagado where the old page said Completado, and Reembolsado when refunded', () => {
    expect(pagoStatus(pay()).label).toBe('Pagado')
    expect(pagoStatus(pay({ status: 'refunded' })).label).toBe('Reembolsado')
  })
  it('a partial refund says how much, in the payment\'s own currency', () => {
    expect(pagoStatus(pay({ partiallyRefunded: true, refundedAmount: 2 })).detail).toBe('Te devolvimos US$ 2.00')
    expect(pagoStatus(pay({ currency: 'PEN', partiallyRefunded: true, refundedAmount: 4 })).detail).toBe('Te devolvimos S/. 4.00')
  })
  it('the method is the stored one (brand and digits are not kept)', () => {
    expect(methodLabel('card')).toBe('Tarjeta')
    expect(methodLabel('apple_pay')).toBe('Apple Pay')
  })
  it('dates as Lima reads them', () => {
    expect(shortDate(new Date('2026-12-08T14:12:00Z'), now)).toBe('8 dic')
    expect(shortDate(new Date('2025-10-14T14:12:00Z'), now)).toBe('14 oct 2025')
    expect(phoneDate(now, now)).toBe('hoy, 9:12')
    expect(phoneDate(new Date('2026-11-12T20:00:00Z'), now)).toBe('12 nov')
  })
})

describe('the refund deadline line', () => {
  it('48 hours from a purchase made today is the day after tomorrow, same time', () => {
    expect(deadlineLine(pay(), now)).toBe('Puedes pedir reembolso hasta pasado mañana, 9:12.')
  })
  it('a 24-hour purchase says mañana', () => {
    expect(deadlineLine(pay({ refundWindowHours: 24 }), now)).toBe('Puedes pedir reembolso hasta mañana, 9:12.')
  })
  it('a payment with no completion has no deadline', () => {
    expect(deadlineLine(pay({ completedAt: undefined }), now)).toBeNull()
  })
  it('the window is the stamped one (an unstamped older payment is held to 48)', () => {
    expect(deadlineLine(pay({ refundWindowHours: undefined, completedAt: new Date(now.getTime() - 40 * HOUR) }), now)).toBe('Puedes pedir reembolso hasta hoy, 17:12.')
  })
})

describe('the server\'s refusals, in our Spanish', () => {
  const fp = (message: string) => Object.assign(new Error(message), { code: 'functions/failed-precondition' })
  it('the window is over', () => {
    const m = refusalMessage(fp('Refunds are only available within 48 hours of purchase. Contact support for assistance.'), pay())
    expect(m).toBe('Ya pasaron las 48 horas para pedir el reembolso de este pago.')
  })
  it('a 24-hour payment names 24', () => {
    expect(refusalMessage(fp('Refunds are only available within 24 hours of purchase.'), pay({ refundWindowHours: 24 }))).toBe('Ya pasaron las 24 horas para pedir el reembolso de este pago.')
  })
  it('the property was removed', () => {
    expect(refusalMessage(fp('The listing this boost was bought for was removed; removed listings are not refunded.'), pay())).toBe('La propiedad de este pago ya no existe, y esas compras no se reembolsan.')
  })
  it('never shows the raw English text, whatever the server says', () => {
    for (const m of ['Only completed payments can be refunded', 'something new', 'This payment was already partly refunded. Contact support.']) {
      expect(refusalMessage(fp(m), pay())).not.toMatch(/[A-Za-z]{3} [a-z]+ [a-z]+ (can|was|is)\b.*(refunded|payments)\.?$/)
      expect(refusalMessage(fp(m), pay())).toMatch(/[áéíóúñ]|\.$/)
    }
    expect(refusalMessage(new Error('boom'), pay())).toBe('Error al procesar el reembolso. Intenta de nuevo.')
  })
})
