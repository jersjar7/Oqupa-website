// PAY-04 — the website's half of choosing who has la asistente: what it sends to the server and how it reads the
// answers. No screen here (the add-on card and "¿Quién tendrá la asistente?" are ASI-18 / NEG-29): these are the calls.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
const callable = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: callable,
}))

import { previewAsistente, setAsistente, GENERIC_ERROR } from '../asistenteAllocationService'

beforeEach(() => {
  call.mockReset()
  callable.mockReset()
  callable.mockImplementation(() => call)
})

const refusal = (reason: string, message: string) => Object.assign(new Error(message), { code: 'functions/failed-precondition', details: { reason } })

const previewData = {
  status: 'preview', unitCents: 599, charged: 2, restored: 0, ending: 0, prorationCents: 2898, asistenteMonthlyCents: 1198,
  monthlyCents: 3194, renewsAt: 1800000000000, endsAt: null, quantity: 2,
}

describe('previewAsistente', () => {
  it('asks manageNegocioAsistente for a preview as the website, with the two lists', async () => {
    call.mockResolvedValueOnce({ data: previewData })
    const out = await previewAsistente({ inmId: 'inmAaaaa11', add: ['bea', 'cai'] })
    expect(callable.mock.calls[0]![1]).toBe('manageNegocioAsistente')
    expect(call).toHaveBeenCalledWith({ action: 'preview', inmId: 'inmAaaaa11', add: ['bea', 'cai'], remove: [], client: { app: 'web' } })
    expect(out).toEqual({ ok: true, data: expect.objectContaining({ prorationCents: 2898, asistenteMonthlyCents: 1198, charged: 2, endsAt: null }) })
  })

  it('removing reads the date it ends', async () => {
    call.mockResolvedValueOnce({ data: { ...previewData, charged: 0, ending: 1, prorationCents: 0, endsAt: 1800000000000 } })
    const out = await previewAsistente({ inmId: 'inmAaaaa11', remove: ['cai'] })
    expect(call).toHaveBeenCalledWith({ action: 'preview', inmId: 'inmAaaaa11', add: [], remove: ['cai'], client: { app: 'web' } })
    expect(out).toMatchObject({ ok: true, data: { ending: 1, endsAt: 1800000000000 } })
  })

  it('a refusal keeps its reason and the server\'s Spanish line', async () => {
    call.mockRejectedValueOnce(refusal('not_a_member', 'Solo un asesor activo de la inmobiliaria, con lugar en el equipo, puede tener la asistente.'))
    expect(await previewAsistente({ inmId: 'inmAaaaa11', add: ['zed'] })).toEqual({
      ok: false, reason: 'not_a_member', message: 'Solo un asesor activo de la inmobiliaria, con lugar en el equipo, puede tener la asistente.',
    })
  })

  it('anything unexpected reads as the generic Spanish message; raw errors never reach the screen', async () => {
    call.mockRejectedValueOnce(new Error('No such price: price_123'))
    expect(await previewAsistente({ inmId: 'inmAaaaa11', add: ['bea'] })).toEqual({ ok: false, reason: 'error', message: GENERIC_ERROR })
    call.mockResolvedValueOnce({ data: { nonsense: true } })
    expect(await previewAsistente({ inmId: 'inmAaaaa11', add: ['bea'] })).toMatchObject({ ok: false, reason: 'error' })
  })

  it('nothing chosen is not sent at all', async () => {
    expect(await previewAsistente({ inmId: 'inmAaaaa11' })).toMatchObject({ ok: false, reason: 'error' })
    expect(call).not.toHaveBeenCalled()
  })
})

describe('setAsistente', () => {
  it('sends the request id so a second click or a retry is the same request', async () => {
    call.mockResolvedValueOnce({ data: { status: 'applied', added: ['bea', 'cai'], restored: [], ending: [], endsAt: null, quantity: 2 } })
    const out = await setAsistente({ inmId: 'inmAaaaa11', add: ['bea', 'cai'], requestId: 'req-12345678' })
    expect(call).toHaveBeenCalledWith({ action: 'set', inmId: 'inmAaaaa11', add: ['bea', 'cai'], remove: [], requestId: 'req-12345678', client: { app: 'web' } })
    expect(out).toEqual({ ok: true, data: { status: 'applied', added: ['bea', 'cai'], restored: [], ending: [], endsAt: null, quantity: 2 } })
  })

  it('a removal answers with the ones ending and the date', async () => {
    call.mockResolvedValueOnce({ data: { status: 'applied', added: [], restored: [], ending: ['cai'], endsAt: 1800000000000, quantity: 1 } })
    expect(await setAsistente({ inmId: 'inmAaaaa11', remove: ['cai'], requestId: 'req-12345678' })).toMatchObject({ ok: true, data: { ending: ['cai'], endsAt: 1800000000000 } })
  })

  it('a card that fails keeps its reason, so the page can say it', async () => {
    call.mockRejectedValueOnce(refusal('payment_failed', 'No pudimos cobrar tu tarjeta. Revisa la tarjeta o prueba con otra.'))
    expect(await setAsistente({ inmId: 'inmAaaaa11', add: ['bea'], requestId: 'req-12345678' })).toMatchObject({ ok: false, reason: 'payment_failed' })
  })

  it('a malformed answer is the generic message', async () => {
    call.mockResolvedValueOnce({ data: { status: 'applied' } })
    expect(await setAsistente({ inmId: 'inmAaaaa11', add: ['bea'], requestId: 'req-12345678' })).toMatchObject({ ok: false, reason: 'error', message: GENERIC_ERROR })
  })
})
