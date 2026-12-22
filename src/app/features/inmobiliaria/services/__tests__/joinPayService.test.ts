// NEG-15d — the calls behind the email's SUMAR button (callable manageJoinPay): which answer the link is in, the
// payment for the one place, and the follow-up when the page returns from Stripe. Only the server's own Spanish
// lines ever reach the screen; Stripe's page is only ever a stripe.com address.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
const callable = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: callable }))

import { joinStatus, startJoinPay, finishJoinPay } from '../joinPayService'
import { FAILED } from '../membershipService'

beforeEach(() => {
  call.mockReset()
  callable.mockReset()
  callable.mockImplementation(() => call)
})

const refusal = (reason: string, message = 'x', extra: Record<string, unknown> = {}) =>
  Object.assign(new Error(message), { code: 'functions/failed-precondition', details: { reason, ...extra } })

describe('joinStatus', () => {
  it('asks as the website and returns the state and the name', async () => {
    call.mockResolvedValueOnce({ data: { state: 'withdrawn', asesorName: 'Pedro Ruiz' } })
    const out = await joinStatus({ inmId: 'inmAaaaa11', asesorUid: 'pedro1' })
    expect(callable.mock.calls[0]![1]).toBe('manageJoinPay')
    expect(call).toHaveBeenCalledWith({ action: 'status', inmId: 'inmAaaaa11', asesorUid: 'pedro1', client: { app: 'web' } })
    expect(out).toEqual({ ok: true, state: 'withdrawn', asesorName: 'Pedro Ruiz' })
  })
  it('an unknown state or a failed call is just not known', async () => {
    call.mockResolvedValueOnce({ data: { state: 'weird' } })
    expect(await joinStatus({ inmId: 'inmAaaaa11', asesorUid: 'pedro1' })).toMatchObject({ ok: false })
    call.mockRejectedValueOnce(new Error('network'))
    expect(await joinStatus({ inmId: 'inmAaaaa11', asesorUid: 'pedro1' })).toMatchObject({ ok: false })
  })
})

describe('startJoinPay', () => {
  const args = { inmId: 'inmAaaaa11', asesorUid: 'pedro1', kind: 'activate-negocio' as const }
  it('sends the kind and a fresh request id; Stripe is the only place it ever sends the browser', async () => {
    call.mockResolvedValueOnce({ data: { status: 'checkout', url: 'https://checkout.stripe.com/c/pay/cs_1' } })
    const out = await startJoinPay(args)
    expect(call).toHaveBeenCalledWith(expect.objectContaining({ action: 'start', inmId: 'inmAaaaa11', asesorUid: 'pedro1', kind: 'activate-negocio', client: { app: 'web' } }))
    expect(call.mock.calls[0]![0].requestId).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(out).toEqual({ ok: true, status: 'checkout', url: 'https://checkout.stripe.com/c/pay/cs_1' })
  })
  it('an address that is not Stripe is never followed', async () => {
    call.mockResolvedValueOnce({ data: { status: 'checkout', url: 'https://evil.example/pay' } })
    expect(await startJoinPay(args)).toEqual({ ok: false, reason: 'error', message: FAILED, state: null })
  })
  it('one place more: accepted, or paid and being finished', async () => {
    call.mockResolvedValueOnce({ data: { status: 'accepted' } })
    expect(await startJoinPay({ ...args, kind: 'add-place' })).toEqual({ ok: true, status: 'accepted' })
    call.mockResolvedValueOnce({ data: { status: 'paid' } })
    expect(await startJoinPay({ ...args, kind: 'add-place' })).toEqual({ ok: true, status: 'paid' })
  })
  it('a request that is gone says which way', async () => {
    call.mockRejectedValueOnce(refusal('request_gone', 'Este pedido ya no está esperando.', { state: 'withdrawn' }))
    expect(await startJoinPay(args)).toEqual({ ok: false, reason: 'request_gone', message: 'Este pedido ya no está esperando.', state: 'withdrawn' })
  })
  it.each([
    ['payment_pending', 'Primero hay que resolver el pago pendiente.'],
    ['plan_ending', 'El plan termina pronto: ya no se pueden hacer cambios.'],
    ['already_subscribed', 'Esta inmobiliaria ya tiene Negocio.'],
    ['unavailable', 'Esta opción todavía no está disponible.'],
    ['busy', 'Hay otro cambio en curso. Inténtalo de nuevo en un momento.'],
  ])('%s shows its fixed Spanish line, whatever the server wrote', async (reason, message) => {
    call.mockRejectedValueOnce(refusal(reason, 'Server said something else'))
    expect(await startJoinPay(args)).toMatchObject({ ok: false, reason, message })
  })
  it('anything unknown, or a raw Stripe error, is the usual line', async () => {
    call.mockRejectedValueOnce(refusal('card_declined', 'Your card was declined: sk_test_1'))
    expect(await startJoinPay(args)).toMatchObject({ ok: false, message: FAILED })
    call.mockRejectedValueOnce(new Error('Stripe: Invalid API Key sk_test_1'))
    expect(await startJoinPay(args)).toMatchObject({ ok: false, message: FAILED })
  })
})

describe('finishJoinPay', () => {
  it('asks the follow-up and returns its answer', async () => {
    call.mockResolvedValueOnce({ data: { status: 'accepted' } })
    expect(await finishJoinPay({ inmId: 'inmAaaaa11', asesorUid: 'pedro1' })).toEqual({ ok: true, status: 'accepted' })
    expect(call).toHaveBeenCalledWith({ action: 'finish', inmId: 'inmAaaaa11', asesorUid: 'pedro1', client: { app: 'web' } })
  })
  it('never throws', async () => {
    call.mockRejectedValueOnce(new Error('network'))
    expect(await finishJoinPay({ inmId: 'inmAaaaa11', asesorUid: 'pedro1' })).toMatchObject({ ok: false })
  })
})
