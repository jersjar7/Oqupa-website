import { describe, it, expect } from 'vitest'
import { GENERIC_ASISTENTE_ERROR, asistenteRefusal } from '../messages'

describe('NEG-29 — every refusal is in our own Spanish', () => {
  it('has a fixed line for each reason the server gives', () => {
    for (const r of ['not_a_member', 'payment_failed', 'plan_ending', 'payment_pending', 'no_subscription', 'busy', 'unavailable']) {
      const line = asistenteRefusal(r)
      expect(line).not.toBe(GENERIC_ASISTENTE_ERROR)
      expect(line).toMatch(/[áéíóú]|\.$/)
    }
  })
  it('says nothing was charged when the card failed', () => {
    expect(asistenteRefusal('payment_failed')).toContain('No te cobramos nada')
  })
  it('an unknown reason (even a raw Stripe one) reads as the generic line', () => {
    expect(asistenteRefusal('card_declined')).toBe(GENERIC_ASISTENTE_ERROR)
    expect(asistenteRefusal('error')).toBe(GENERIC_ASISTENTE_ERROR)
    expect(asistenteRefusal('toString')).toBe(GENERIC_ASISTENTE_ERROR)
  })
})
