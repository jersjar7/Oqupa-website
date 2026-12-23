// @vitest-environment jsdom
// PUB-25 — the call behind «CONTINUAR AL PAGO» on Destacar (callable createDestacarCheckoutSession, PAY-05).
// Every refusal is shown in OUR Spanish words; nothing the server or Stripe says is ever shown.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: (_f: unknown, name: string) => (data: unknown) => h.call(name, data),
}))

import {
  GENERIC_DESTACAR_ERROR, startDestacarCheckout, rememberPendingDestacar, readPendingDestacar, clearPendingDestacar, DESTACAR_MESSAGES,
} from '../destacarService'

const err = (reason: unknown, message = 'RAW SERVER TEXT stripe sk_test') => Object.assign(new Error(message), { code: 'functions/failed-precondition', details: { reason } })

describe('startDestacarCheckout', () => {
  beforeEach(() => { h.call.mockReset(); window.sessionStorage.clear() })

  it('asks for a session with the listing, the web client and the 24-hour terms, and gives back the Stripe page', async () => {
    h.call.mockResolvedValue({ data: { url: 'https://checkout.stripe.com/c/pay/cs_test_1' } })
    const out = await startDestacarCheckout({ listingId: 'L1' })
    expect(h.call).toHaveBeenCalledWith('createDestacarCheckoutSession', { listingId: 'L1', client: { app: 'web' }, refundTerms: 'full-24h' })
    expect(out).toEqual({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_1' })
  })

  it('sends the RUC only when there is one', async () => {
    h.call.mockResolvedValue({ data: { url: 'https://checkout.stripe.com/x' } })
    await startDestacarCheckout({ listingId: 'L1', buyerRuc: '20123456786' })
    expect(h.call).toHaveBeenCalledWith('createDestacarCheckoutSession', { listingId: 'L1', buyerRuc: '20123456786', client: { app: 'web' }, refundTerms: 'full-24h' })
  })

  it('refuses an address that is not Stripe\'s', async () => {
    h.call.mockResolvedValue({ data: { url: 'https://evil.example.com/pay' } })
    expect(await startDestacarCheckout({ listingId: 'L1' })).toEqual({ ok: false, reason: 'error', message: GENERIC_DESTACAR_ERROR })
  })

  it.each(Object.keys(DESTACAR_MESSAGES))('shows our own words for the refusal %s, never the server\'s', async (reason) => {
    h.call.mockRejectedValue(err(reason))
    const out = await startDestacarCheckout({ listingId: 'L1' })
    expect(out.ok).toBe(false)
    if (out.ok) return
    expect(out.reason).toBe(reason)
    expect(out.message).toBe(DESTACAR_MESSAGES[reason])
    expect(out.message).not.toMatch(/RAW|stripe|sk_test/i)
  })

  it('says the fourth boost is refused, in the personal and the company words', async () => {
    h.call.mockRejectedValue(err('capFull', 'Tu inmobiliaria ya tiene 3 propiedades destacadas a la vez, el máximo. Podrás destacar otra cuando termine una.'))
    const company = await startDestacarCheckout({ listingId: 'L1' })
    expect(company).toMatchObject({ ok: false, message: 'Tu inmobiliaria ya tiene 3 propiedades destacadas a la vez, el máximo. Podrás destacar otra cuando termine una.' })
    h.call.mockRejectedValue(err('capFull', 'texto raro'))
    const own = await startDestacarCheckout({ listingId: 'L1' })
    expect(own).toMatchObject({ ok: false, message: 'Ya tienes 3 propiedades destacadas a la vez, el máximo. Podrás destacar otra cuando termine una.' })
  })

  it('an unknown reason, or no reason, is the generic line', async () => {
    h.call.mockRejectedValue(err('somethingNew'))
    expect(await startDestacarCheckout({ listingId: 'L1' })).toMatchObject({ ok: false, message: GENERIC_DESTACAR_ERROR })
    h.call.mockRejectedValue(new Error('boom'))
    expect(await startDestacarCheckout({ listingId: 'L1' })).toMatchObject({ ok: false, message: GENERIC_DESTACAR_ERROR })
  })

  it('every message is Spanish with accents and free of English', () => {
    for (const m of [...Object.values(DESTACAR_MESSAGES), GENERIC_DESTACAR_ERROR]) expect(m).toMatch(/[a-záéíóú]/i)
    expect(DESTACAR_MESSAGES.rucNotFound).toBe('No encontramos este RUC en SUNAT. Revisa el número.')
  })
})

describe('the listing remembered across the trip to Stripe', () => {
  beforeEach(() => window.sessionStorage.clear())
  it('is remembered, read back and cleared', () => {
    expect(readPendingDestacar()).toBeNull()
    rememberPendingDestacar('L9')
    expect(readPendingDestacar()).toBe('L9')
    clearPendingDestacar()
    expect(readPendingDestacar()).toBeNull()
  })
  it('a storage that throws never breaks the page', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(readPendingDestacar()).toBeNull()
    spy.mockRestore()
  })
})
