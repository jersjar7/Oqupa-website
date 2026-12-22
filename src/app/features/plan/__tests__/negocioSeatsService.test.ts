// PAY-03 — the website's half of changing places: what it sends to the server and how it reads the answers.
// No screen here (the Plan page is PLN-01, the Equipo places card NEG-28): these are the calls they will make.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
const callable = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: callable,
}))

import {
  previewSeats, setSeats, cancelReduction, openStripePage, newSeatRequestId, GENERIC_ERROR,
} from '../negocioSeatsService'

beforeEach(() => {
  call.mockReset()
  callable.mockReset()
  callable.mockImplementation(() => call)
})

const refusal = (reason: string, message: string, extra: object = {}) => Object.assign(new Error(message), { code: 'functions/failed-precondition', details: { reason, ...extra } })

describe('previewSeats', () => {
  it('asks manageNegocioSeats for a preview as the website; the server decides who she is', async () => {
    call.mockResolvedValueOnce({ data: { status: 'preview', seats: 3, target: 4, prorationCents: 203, monthlyCents: 1896, renewsAt: 1800000000000, effectiveAt: null, minimum: 2 } })
    const out = await previewSeats({ inmId: 'inmAaaaa11', seats: 4 })
    expect(callable.mock.calls[0]![1]).toBe('manageNegocioSeats')
    expect(call).toHaveBeenCalledWith({ action: 'preview', inmId: 'inmAaaaa11', seats: 4, client: { app: 'web' } })
    expect(out).toEqual({ ok: true, data: expect.objectContaining({ prorationCents: 203, monthlyCents: 1896, target: 4 }) })
  })

  it('a refusal comes back with its reason and the server\'s Spanish message', async () => {
    call.mockRejectedValueOnce(refusal('seats_in_use', 'No se puede bajar de los lugares en uso más las invitaciones guardadas.', { minimum: 5 }))
    expect(await previewSeats({ inmId: 'inmAaaaa11', seats: 1 })).toEqual({
      ok: false, reason: 'seats_in_use', message: 'No se puede bajar de los lugares en uso más las invitaciones guardadas.', minimum: 5,
    })
  })

  it('anything unexpected reads as the generic Spanish message; raw errors never reach the screen', async () => {
    call.mockRejectedValueOnce(new Error('No such price: price_123'))
    expect(await previewSeats({ inmId: 'inmAaaaa11', seats: 4 })).toEqual({ ok: false, reason: 'error', message: GENERIC_ERROR, minimum: null })
    call.mockResolvedValueOnce({ data: { nonsense: true } })
    expect(await previewSeats({ inmId: 'inmAaaaa11', seats: 4 })).toMatchObject({ ok: false, reason: 'error' })
  })
})

describe('setSeats', () => {
  it('sends the request id so a second click or a retry is the same request', async () => {
    call.mockResolvedValueOnce({ data: { status: 'increased', seats: 4, seatsNext: null, effectiveAt: null } })
    const out = await setSeats({ inmId: 'inmAaaaa11', seats: 4, requestId: 'req-12345678' })
    expect(call).toHaveBeenCalledWith({ action: 'set', inmId: 'inmAaaaa11', seats: 4, requestId: 'req-12345678', client: { app: 'web' } })
    expect(out).toEqual({ ok: true, data: { status: 'increased', seats: 4, seatsNext: null, effectiveAt: null } })
  })

  it('a reduction answers scheduled, with the date it starts', async () => {
    call.mockResolvedValueOnce({ data: { status: 'scheduled', seats: 4, seatsNext: 3, effectiveAt: 1800000000000 } })
    expect(await setSeats({ inmId: 'inmAaaaa11', seats: 3, requestId: 'req-12345678' })).toMatchObject({ ok: true, data: { status: 'scheduled', seatsNext: 3 } })
  })

  it('refused: the reason is kept', async () => {
    call.mockRejectedValueOnce(refusal('plan_ending', 'El plan termina pronto: ya no se pueden cambiar los lugares.'))
    expect(await setSeats({ inmId: 'inmAaaaa11', seats: 4, requestId: 'req-12345678' })).toMatchObject({ ok: false, reason: 'plan_ending' })
  })
})

describe('cancelReduction', () => {
  it('is its own request: no number of places, the same request id on a retry', async () => {
    call.mockResolvedValueOnce({ data: { status: 'kept', seats: 4, seatsNext: null, effectiveAt: null } })
    const out = await cancelReduction({ inmId: 'inmAaaaa11', requestId: 'req-12345678' })
    expect(call).toHaveBeenCalledWith({ action: 'cancelReduction', inmId: 'inmAaaaa11', requestId: 'req-12345678', client: { app: 'web' } })
    expect(out).toEqual({ ok: true, data: { status: 'kept', seats: 4, seatsNext: null, effectiveAt: null } })
  })

  it('a refusal keeps its reason and the Spanish line', async () => {
    call.mockRejectedValueOnce(refusal('busy', 'Hay otro cambio en curso. Inténtalo de nuevo en un momento.'))
    expect(await cancelReduction({ inmId: 'inmAaaaa11', requestId: 'req-12345678' })).toMatchObject({ ok: false, reason: 'busy' })
    call.mockResolvedValueOnce({ data: { status: 'scheduled', seats: 4 } })
    expect(await cancelReduction({ inmId: 'inmAaaaa11', requestId: 'req-12345678' })).toMatchObject({ ok: false, reason: 'error' })
  })
})

describe('openStripePage', () => {
  it('card and cancel are the only two pages', async () => {
    call.mockResolvedValueOnce({ data: { url: 'https://billing.stripe.com/p/session/x' } })
    expect(await openStripePage({ inmId: 'inmAaaaa11', flow: 'cancel' })).toEqual({ ok: true, url: 'https://billing.stripe.com/p/session/x' })
    expect(callable.mock.calls[0]![1]).toBe('createNegocioPortalSession')
    expect(call).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', flow: 'cancel', client: { app: 'web' } })
  })

  it('only a Stripe address is ever returned to be opened', async () => {
    call.mockResolvedValueOnce({ data: { url: 'https://evil.example/phish' } })
    expect(await openStripePage({ inmId: 'inmAaaaa11', flow: 'card' })).toMatchObject({ ok: false, reason: 'error' })
    call.mockResolvedValueOnce({ data: { url: 'javascript:alert(1)' } })
    expect(await openStripePage({ inmId: 'inmAaaaa11', flow: 'card' })).toMatchObject({ ok: false })
  })

  it('a failure reads as the generic Spanish message', async () => {
    call.mockRejectedValueOnce(new Error('boom'))
    expect(await openStripePage({ inmId: 'inmAaaaa11', flow: 'card' })).toMatchObject({ ok: false, reason: 'error', message: GENERIC_ERROR })
  })
})

describe('newSeatRequestId', () => {
  it('is unique per click and accepted by the server\'s format', () => {
    const a = newSeatRequestId()
    const b = newSeatRequestId()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
  })
})
