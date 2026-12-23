// PLN-01b — the website's half of the two new server actions of manageNegocioSeats: `plan` (facts, card, payments) and
// `keepPlan` (SEGUIR CON NEGOCIO). What is sent, and how little of the answer is trusted.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
const callable = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: callable }))

import { readPlanFacts, keepPlan } from '../planFactsService'
import { GENERIC_ERROR } from '../negocioSeatsService'

beforeEach(() => {
  call.mockReset()
  callable.mockReset()
  callable.mockImplementation(() => call)
})

const INV = {
  id: 'in_1', number: 'N-1', createdMs: 1_700_000_000_000, periodStartMs: 1_700_000_000_000, periodEndMs: 1_702_600_000_000, amountCents: 3991,
  currency: 'usd', status: 'paid', includesAsistente: true, pdfUrl: 'https://pay.stripe.com/invoice/x/pdf', hostedUrl: 'https://invoice.stripe.com/i/x',
}
const FACTS = {
  status: 'ok', state: 'active', seats: 7, negocioCents: 2793, asistenteCents: 1198, totalCents: 3991, ending: false, renewsAt: 1_800_000_000_000, endsAt: null,
  card: { brand: 'visa', last4: '4242' }, invoices: [INV],
}
const refusal = (reason: string, message: string) => Object.assign(new Error(message), { code: 'functions/failed-precondition', details: { reason } })

describe('readPlanFacts · ASI-19 grace', () => {
  it('carries the day the retries end when the server says it, and nothing otherwise', async () => {
    call.mockResolvedValueOnce({ data: { ...FACTS, state: 'past_due', graceUntil: 1_801_000_000_000 } })
    expect((await readPlanFacts({ inmId: 'inmAaaaa11' }) as { data: { graceUntil: number | null } }).data.graceUntil).toBe(1_801_000_000_000)
    call.mockResolvedValueOnce({ data: { ...FACTS, graceUntil: 'soon' } })
    expect((await readPlanFacts({ inmId: 'inmAaaaa11' }) as { data: { graceUntil: number | null } }).data.graceUntil).toBeNull()
  })
})

describe('readPlanFacts', () => {
  it('asks manageNegocioSeats for the plan as the website; the server decides who she is', async () => {
    call.mockResolvedValueOnce({ data: FACTS })
    const out = await readPlanFacts({ inmId: 'inmAaaaa11' })
    expect(callable.mock.calls[0]![1]).toBe('manageNegocioSeats')
    expect(call).toHaveBeenCalledWith({ action: 'plan', inmId: 'inmAaaaa11', client: { app: 'web' } })
    const { status: _status, ...rest } = FACTS
    expect(out).toEqual({ ok: true, data: { ...rest, keepable: true, retryAt: null, rejected: null, graceUntil: null } })
  })
  it('keepable defaults to yes and reads false only when the server says so', async () => {
    call.mockResolvedValueOnce({ data: FACTS })
    expect((await readPlanFacts({ inmId: 'inmAaaaa11' }) as { data: { keepable: boolean } }).data.keepable).toBe(true)
    call.mockResolvedValueOnce({ data: { ...FACTS, keepable: false } })
    expect((await readPlanFacts({ inmId: 'inmAaaaa11' }) as { data: { keepable: boolean } }).data.keepable).toBe(false)
  })
  it('keeps an ending plan with its end date', async () => {
    call.mockResolvedValueOnce({ data: { ...FACTS, ending: true, endsAt: 1_800_000_000_000 } })
    const out = await readPlanFacts({ inmId: 'inmAaaaa11' })
    expect(out.ok && out.data.ending && out.data.endsAt).toBe(1_800_000_000_000)
  })
  it('a missing card or unreadable payments stay null; nothing is invented', async () => {
    call.mockResolvedValueOnce({ data: { ...FACTS, card: null, invoices: null } })
    const out = await readPlanFacts({ inmId: 'inmAaaaa11' })
    expect(out.ok && out.data.card).toBeNull()
    expect(out.ok && out.data.invoices).toBeNull()
  })
  it('drops a card with odd fields and a receipt address that is not on stripe.com', async () => {
    call.mockResolvedValueOnce({ data: {
      ...FACTS, card: { brand: '<b>', last4: '42' },
      invoices: [{ ...INV, pdfUrl: 'https://evil.example/x.pdf', hostedUrl: 'javascript:alert(1)' }, { ...INV, id: 'in_2', pdfUrl: 'https://stripe.com.evil.example/x.pdf' }],
    } })
    const out = await readPlanFacts({ inmId: 'inmAaaaa11' })
    expect(out.ok && out.data.card).toBeNull()
    expect(out.ok && out.data.invoices!.map((i) => [i.pdfUrl, i.hostedUrl])).toEqual([[null, null], [null, 'https://invoice.stripe.com/i/x']])
  })
  it('skips an invoice that is not a clean row (no id, odd amount)', async () => {
    call.mockResolvedValueOnce({ data: { ...FACTS, invoices: [INV, { ...INV, id: '' }, { ...INV, id: 'in_9', amountCents: 'x' }, null] } })
    const out = await readPlanFacts({ inmId: 'inmAaaaa11' })
    expect(out.ok && out.data.invoices!.map((i) => i.id)).toEqual(['in_1'])
  })
  it('an answer that is not a plan is the generic error', async () => {
    call.mockResolvedValueOnce({ data: { status: 'ok', totalCents: 'x' } })
    expect(await readPlanFacts({ inmId: 'inmAaaaa11' })).toMatchObject({ ok: false, reason: 'error', message: GENERIC_ERROR })
    call.mockResolvedValueOnce({ data: null })
    expect(await readPlanFacts({ inmId: 'inmAaaaa11' })).toMatchObject({ ok: false, reason: 'error' })
  })
  it('a refusal keeps its reason; raw errors never reach the screen', async () => {
    call.mockRejectedValueOnce(refusal('no_subscription', 'Esta inmobiliaria no tiene Negocio activo.'))
    expect(await readPlanFacts({ inmId: 'inmAaaaa11' })).toMatchObject({ ok: false, reason: 'no_subscription' })
    call.mockRejectedValueOnce(new Error('Stripe exploded cus_123'))
    expect(await readPlanFacts({ inmId: 'inmAaaaa11' })).toEqual({ ok: false, reason: 'error', message: GENERIC_ERROR, minimum: null })
  })
})

describe('keepPlan', () => {
  it('sends keepPlan with one request id, as the website', async () => {
    call.mockResolvedValueOnce({ data: { status: 'kept', renewsAt: 1_800_000_000_000 } })
    const out = await keepPlan({ inmId: 'inmAaaaa11', requestId: 'req-00000001' })
    expect(call).toHaveBeenCalledWith({ action: 'keepPlan', inmId: 'inmAaaaa11', requestId: 'req-00000001', client: { app: 'web' } })
    expect(out).toEqual({ ok: true, data: { status: 'kept', renewsAt: 1_800_000_000_000 } })
  })
  it('unchanged counts as success too (the plan was not ending any more)', async () => {
    call.mockResolvedValueOnce({ data: { status: 'unchanged', renewsAt: null } })
    expect(await keepPlan({ inmId: 'inmAaaaa11', requestId: 'req-00000001' })).toEqual({ ok: true, data: { status: 'unchanged', renewsAt: null } })
  })
  it('a refusal (plan_ended) keeps its reason', async () => {
    call.mockRejectedValueOnce(refusal('plan_ended', 'El plan ya terminó.'))
    expect(await keepPlan({ inmId: 'inmAaaaa11', requestId: 'req-00000001' })).toMatchObject({ ok: false, reason: 'plan_ended' })
  })
  it('an unknown answer is the generic error', async () => {
    call.mockResolvedValueOnce({ data: { status: 'wat' } })
    expect(await keepPlan({ inmId: 'inmAaaaa11', requestId: 'req-00000001' })).toMatchObject({ ok: false, reason: 'error' })
  })
})
