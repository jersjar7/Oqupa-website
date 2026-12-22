// PLN-01b — the words for the card line and the period of a payment.
import { describe, it, expect } from 'vitest'
import { cardLine, periodRange, planRefusal } from '../planWords'

describe('cardLine', () => {
  it('names brands the way people say them, with the last four', () => {
    expect(cardLine({ brand: 'visa', last4: '4242' })).toBe('Visa •••• 4242')
    expect(cardLine({ brand: 'mastercard', last4: '4444' })).toBe('Mastercard •••• 4444')
    expect(cardLine({ brand: 'amex', last4: '0005' })).toBe('American Express •••• 0005')
    expect(cardLine({ brand: 'cartes_bancaires', last4: '1111' })).toBe('Cartes Bancaires •••• 1111')
    expect(cardLine({ brand: 'some_new_brand', last4: '1111' })).toBe('Some New Brand •••• 1111')
  })
})

describe('periodRange', () => {
  it('ends the day before the next period starts (Lima days)', () => {
    expect(periodRange(Date.UTC(2026, 11, 7, 17), Date.UTC(2027, 0, 7, 17))).toBe('7 dic – 6 ene')
  })
})

describe('the new refusals', () => {
  it('say plan_ended and closing in our words', () => {
    expect(planRefusal('plan_ended')).toBe('Tu plan ya terminó. Puedes contratar Negocio otra vez.')
    expect(planRefusal('closing')).toBe('Este plan termina porque la inmobiliaria se está cerrando.')
  })
})
