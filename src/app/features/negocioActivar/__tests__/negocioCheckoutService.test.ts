// NEG-28 — the call that opens Stripe's page for Negocio (callable createNegocioCheckoutSession, PAY-02).
// Seats on the wire are EXTRA seats (the first asesor is the base price). Only the server's own Spanish
// refusals ever reach the screen; anything else reads as the generic line.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
const callable = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: callable }))

import { startNegocioCheckout, GENERIC_CHECKOUT_ERROR } from '../negocioCheckoutService'

beforeEach(() => {
  call.mockReset()
  callable.mockReset()
  callable.mockImplementation(() => call)
})

const refusal = (reason: string, message: string) => Object.assign(new Error(message), { code: 'functions/permission-denied', details: { reason } })

describe('startNegocioCheckout', () => {
  it('sends the company, the extra seats (asesores minus the first) and the website as client', async () => {
    call.mockResolvedValueOnce({ data: { url: 'https://checkout.stripe.com/c/pay/cs_test_1', sessionId: 'cs_test_1' } })
    const out = await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 5 })
    expect(callable.mock.calls[0]![1]).toBe('createNegocioCheckoutSession')
    expect(call).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', extraSeats: 4, client: { app: 'web' } })
    expect(out).toEqual({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_1' })
  })

  it('one asesor sends no extra seats', async () => {
    call.mockResolvedValueOnce({ data: { url: 'https://checkout.stripe.com/c/pay/x' } })
    await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 1 })
    expect(call).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', extraSeats: 0, client: { app: 'web' } })
  })

  it('never sends an out-of-range number of asesores', async () => {
    for (const seats of [0, -1, 201, 2.5, NaN]) {
      expect(await startNegocioCheckout({ inmId: 'inmAaaaa11', seats })).toMatchObject({ ok: false, reason: 'invalid' })
    }
    expect(call).not.toHaveBeenCalled()
  })

  it.each([
    ['unavailable', 'Esta opción todavía no está disponible.'],
    ['invalid', 'Revisa los datos e inténtalo otra vez.'],
    ['forbidden', 'Solo un administrador de la inmobiliaria puede contratar Negocio.'],
    ['wrong_account', 'Solo un administrador de la inmobiliaria puede contratar Negocio.'],
    ['already_subscribed', 'Esta inmobiliaria ya tiene Negocio.'],
    ['seats_in_use', 'Tu equipo usa más lugares. Sube el número e inténtalo otra vez.'],
  ])('a %s refusal shows the server\'s Spanish message', async (reason, message) => {
    call.mockRejectedValueOnce(refusal(reason, message))
    expect(await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 3 })).toEqual({ ok: false, reason, message })
  })

  it('seats_in_use with the server\'s minimum names the number (NEG-32 walk)', async () => {
    call.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/failed-precondition', details: { reason: 'seats_in_use', minimum: 4 } }))
    expect(await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 2 })).toEqual({
      ok: false, reason: 'seats_in_use', message: 'Tu equipo usa 4 lugares. Sube el número a 4 o más e inténtalo otra vez.',
    })
  })

  it('an unknown reason, a raw error or a message in English reads as the generic line', async () => {
    call.mockRejectedValueOnce(refusal('no_such_price', 'No such price: price_123'))
    expect(await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 3 })).toEqual({ ok: false, reason: 'error', message: GENERIC_CHECKOUT_ERROR })
    call.mockRejectedValueOnce(new Error('Stripe: Invalid API Key provided: sk_test_123'))
    expect(await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 3 })).toEqual({ ok: false, reason: 'error', message: GENERIC_CHECKOUT_ERROR })
    call.mockRejectedValueOnce(refusal('already_subscribed', 'This company already has a plan'))
    expect(await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 3 })).toMatchObject({ reason: 'already_subscribed', message: 'Esta inmobiliaria ya tiene Negocio.' })
  })

  it('only an https address on stripe.com is ever handed back to be opened', async () => {
    for (const url of ['http://checkout.stripe.com/x', 'https://evil.example/stripe.com', 'https://checkout.stripe.com.evil.example/x', 'javascript:alert(1)', undefined, 5]) {
      call.mockResolvedValueOnce({ data: { url } })
      expect(await startNegocioCheckout({ inmId: 'inmAaaaa11', seats: 3 })).toEqual({ ok: false, reason: 'error', message: GENERIC_CHECKOUT_ERROR })
    }
  })
})
