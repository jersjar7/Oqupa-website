// @vitest-environment jsdom
// PLN-01b — the Plan page with the server's new pieces, as drawn: the card line (Visa •••• 4242), «Pagos y recibos» with
// Recibo PDF (F66), the ending banner with its date and SEGUIR CON NEGOCIO (F68) and «Sigues con Negocio. Se renueva el …» (F69).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const JAN7 = Date.UTC(2027, 0, 7, 17)
const D = 86_400_000
const MEMBERS = [
  { uid: 'u1', name: 'Lucía Paredes', photoKey: null, role: 'asesor', attends: true },
  { uid: 'u2', name: 'Diego Ramírez', photoKey: null, role: 'asesor', attends: true },
  { uid: 'u3', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true },
]
const state = vi.hoisted(() => ({
  holders: ['u1', 'u2'] as string[],
  previewSeats: vi.fn(),
  previewAsistente: vi.fn(),
  readPlanFacts: vi.fn(),
  keepPlan: vi.fn(),
  toastOk: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => state.toastOk(...a), error: vi.fn() } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'u3' }, user: {} }) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => true, useCapabilitySwitch: () => true }))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ on: true, ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }, settled: true, ready: true }),
}))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => ({ usdToPen: 3.75, rateDate: '2026-12-22' }) }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: { plan: 'negocio', seats: 7, used: 5, held: 1, free: 1 }, members: MEMBERS } })),
}))
vi.mock('@/app/features/negocioAsistente/holders', () => ({ readAsistenteHolders: vi.fn(async () => state.holders) }))
vi.mock('@/app/features/negocio/services/negocioService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/negocio/services/negocioService')>()),
  listCompanyListings: vi.fn(async () => ({ ok: true, listings: [], truncated: false })),
}))
vi.mock('../negocioSeatsService', async (orig) => ({
  ...(await orig<typeof import('../negocioSeatsService')>()),
  previewSeats: (...a: unknown[]) => state.previewSeats(...a),
}))
vi.mock('../asistenteAllocationService', async (orig) => ({ ...(await orig<typeof import('../asistenteAllocationService')>()), previewAsistente: (...a: unknown[]) => state.previewAsistente(...a) }))
vi.mock('../planFactsService', async (orig) => ({
  ...(await orig<typeof import('../planFactsService')>()),
  readPlanFacts: (...a: unknown[]) => state.readPlanFacts(...a),
  keepPlan: (...a: unknown[]) => state.keepPlan(...a),
}))

import PlanPage from '../PlanPage'

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }

const renderPage = () => render(<MemoryRouter initialEntries={['/app/plan']}><Routes><Route path="/app/plan" element={<PlanPage />} /></Routes></MemoryRouter>)
const inv = (id: string, createdMs: number, over: object = {}) => ({
  id, number: id, createdMs, periodStartMs: createdMs, periodEndMs: createdMs + 31 * D, amountCents: 3991, currency: 'usd', status: 'paid', includesAsistente: true,
  pdfUrl: `https://pay.stripe.com/invoice/${id}/pdf`, hostedUrl: `https://invoice.stripe.com/i/${id}`, ...over,
})
const facts = (over: object = {}) => ({
  ok: true as const,
  data: {
    state: 'active', keepable: true, seats: 7, negocioCents: 2793, asistenteCents: 1198, totalCents: 3991, ending: false, renewsAt: JAN7, endsAt: null,
    card: { brand: 'visa', last4: '4242' },
    invoices: [inv('in_3', Date.UTC(2026, 11, 7, 17)), inv('in_2', Date.UTC(2026, 10, 7, 17)), inv('in_1', Date.UTC(2026, 9, 7, 17), { amountCents: 2793, includesAsistente: false })],
    ...over,
  },
})

beforeEach(() => {
  cleanup()
  state.holders = ['u1', 'u2']
  state.toastOk.mockReset()
  state.previewSeats = vi.fn(async (p: { seats: number }) => ({ ok: true, data: { status: 'unchanged', seats: 7, target: p.seats, prorationCents: 0, monthlyCents: 2793, renewsAt: JAN7, effectiveAt: null, minimum: 6 } }))
  state.previewAsistente = vi.fn(async () => ({ ok: true, data: { status: 'unchanged', unitCents: 599, charged: 0, restored: 0, ending: 0, prorationCents: 0, asistenteMonthlyCents: 1198, monthlyCents: 3991, renewsAt: JAN7, endsAt: null, quantity: 2 } }))
  state.readPlanFacts = vi.fn(async () => facts())
  state.keepPlan = vi.fn(async () => ({ ok: true, data: { status: 'kept', renewsAt: JAN7 } }))
})

describe('the card line and «Pagos y recibos» (F66)', () => {
  it('shows «Tarjeta · Visa •••• 4242» in the plan card', async () => {
    renderPage()
    expect(await screen.findByText('Visa •••• 4242')).toBeTruthy()
    expect(screen.getByText('Tarjeta')).toBeTruthy()
    expect(state.readPlanFacts).toHaveBeenCalledWith({ inmId: 'inmAaaaa11' })
  })
  it('lists each payment: date, what it paid for with its period, the amount with its soles, Recibo PDF', async () => {
    renderPage()
    const box = within(await screen.findByRole('region', { name: 'Pagos y recibos' }))
    expect(box.getByText('Fecha')).toBeTruthy(); expect(box.getByText('Concepto')).toBeTruthy(); expect(box.getByText('Monto')).toBeTruthy()
    const rows = box.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[0]!).getByText('7 dic')).toBeTruthy()
    expect(within(rows[0]!).getByText(/Oqupa Negocio y Asistente · 7 dic – 6 ene/)).toBeTruthy()
    expect(within(rows[0]!).getByText('US$ 39.91')).toBeTruthy()
    expect(within(rows[0]!).getByText(/aprox\. S\/\. 149\.70/)).toBeTruthy()
    expect(within(rows[2]!).getByText(/Oqupa Negocio · 7 oct – 6 nov/)).toBeTruthy()
    const link = within(rows[0]!).getByRole('link', { name: 'Recibo PDF' })
    expect(link.getAttribute('href')).toBe('https://pay.stripe.com/invoice/in_3/pdf')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toMatch(/noopener/)
    expect(box.getByText('Cada recibo lleva el RUC de Sol del Norte y el IGV que incluye el pago.')).toBeTruthy()
  })
  it('falls back to the invoice page when there is no PDF, and shows no link when there is neither', async () => {
    state.readPlanFacts = vi.fn(async () => facts({ invoices: [inv('in_a', Date.UTC(2026, 11, 7, 17), { pdfUrl: null }), inv('in_b', Date.UTC(2026, 10, 7, 17), { pdfUrl: null, hostedUrl: null })] }))
    renderPage()
    const box = within(await screen.findByRole('region', { name: 'Pagos y recibos' }))
    const links = box.getAllByRole('link', { name: 'Recibo PDF' })
    expect(links).toHaveLength(1)
    expect(links[0]!.getAttribute('href')).toBe('https://invoice.stripe.com/i/in_a')
  })
  it('lists only paid invoices (an unpaid one is not a payment)', async () => {
    state.readPlanFacts = vi.fn(async () => facts({ invoices: [inv('in_o', Date.UTC(2026, 11, 20, 17), { status: 'open' }), inv('in_p', Date.UTC(2026, 11, 7, 17))] }))
    renderPage()
    const box = within(await screen.findByRole('region', { name: 'Pagos y recibos' }))
    expect(box.getAllByRole('row').slice(1)).toHaveLength(1)
  })
  it('without facts (the read failed) the plan card still shows and the two extras are simply absent', async () => {
    state.readPlanFacts = vi.fn(async () => ({ ok: false, reason: 'error', message: 'x', minimum: null }))
    renderPage()
    expect(await screen.findByText('IGV incluido · El RUC va en tu recibo')).toBeTruthy()
    expect(screen.queryByText('Tarjeta')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Pagos y recibos' })).toBeNull()
  })
  it('no card on file: no card line; no payments yet: no payments card', async () => {
    state.readPlanFacts = vi.fn(async () => facts({ card: null, invoices: [] }))
    renderPage()
    expect(await screen.findByText('IGV incluido · El RUC va en tu recibo')).toBeTruthy()
    expect(screen.queryByText('Tarjeta')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Pagos y recibos' })).toBeNull()
  })
  it('names brands the way people say them', async () => {
    state.readPlanFacts = vi.fn(async () => facts({ card: { brand: 'amex', last4: '0005' } }))
    renderPage()
    expect(await screen.findByText('American Express •••• 0005')).toBeTruthy()
  })
})

describe('a plan that is ending (F68)', () => {
  beforeEach(() => {
    state.previewSeats = vi.fn(async () => ({ ok: false, reason: 'plan_ending', message: 'x', minimum: null }))
    state.readPlanFacts = vi.fn(async () => facts({ ending: true, endsAt: JAN7 }))
  })
  it('gets the end date and the amounts from the server\'s own read, not from this browser', async () => {
    renderPage()
    expect(await screen.findByText('Tu plan termina el 7 de enero')).toBeTruthy()
    expect(screen.getByText('Termina el 7 ene')).toBeTruthy()
    expect(screen.getAllByText('US$ 39.91').length).toBeGreaterThan(0)
    expect(screen.getAllByText('US$ 27.93').length).toBeGreaterThan(0)
    expect(screen.getByText('US$ 11.98')).toBeTruthy()
    expect(screen.getByText(/Ninguno · termina el 7 de enero/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancelar el plan' })).toBeNull()
    expect(screen.getByText('Visa •••• 4242')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Pagos y recibos' })).toBeTruthy()
  })
  it('has no SEGUIR CON NEGOCIO when the system ends the plan (closing, no titular): the server would refuse it', async () => {
    state.readPlanFacts = vi.fn(async () => facts({ ending: true, endsAt: JAN7, keepable: false }))
    renderPage()
    expect(await screen.findByText('Tu plan termina el 7 de enero')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Seguir con Negocio' })).toBeNull()
  })
  it('says «Tu plan termina pronto» only when even that read fails', async () => {
    state.readPlanFacts = vi.fn(async () => ({ ok: false, reason: 'error', message: 'x', minimum: null }))
    renderPage()
    expect(await screen.findByText('Tu plan termina pronto')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Seguir con Negocio' })).toBeTruthy()
  })
  it('keeps nothing in this browser any more', async () => {
    renderPage()
    await screen.findByText('Tu plan termina el 7 de enero')
    expect(window.sessionStorage.length).toBe(0)
  })
})

describe('SEGUIR CON NEGOCIO (F68 → F69)', () => {
  beforeEach(() => {
    state.previewSeats = vi.fn(async () => ({ ok: false, reason: 'plan_ending', message: 'x', minimum: null }))
    state.readPlanFacts = vi.fn(async () => facts({ ending: true, endsAt: JAN7 }))
  })
  const press = async () => { renderPage(); await screen.findByText('Tu plan termina el 7 de enero'); fireEvent.click(screen.getByRole('button', { name: 'Seguir con Negocio' })) }

  it('turns the cancellation off with one request, reads the page again and says «Sigues con Negocio. Se renueva el 7 de enero.»', async () => {
    await press()
    await waitFor(() => expect(state.keepPlan).toHaveBeenCalledTimes(1))
    expect(state.keepPlan.mock.calls[0]![0]).toMatchObject({ inmId: 'inmAaaaa11' })
    expect(String(state.keepPlan.mock.calls[0]![0].requestId).length).toBeGreaterThan(7)
    await waitFor(() => expect(state.toastOk).toHaveBeenCalledWith('Sigues con Negocio. Se renueva el 7 de enero.'))
    expect(state.readPlanFacts.mock.calls.length).toBeGreaterThan(1)
  })
  it('after it, the page is the healthy one again: no banner, Cancelar el plan is back', async () => {
    state.keepPlan = vi.fn(async () => {
      state.previewSeats = vi.fn(async (p: { seats: number }) => ({ ok: true, data: { status: 'unchanged', seats: 7, target: p.seats, prorationCents: 0, monthlyCents: 2793, renewsAt: JAN7, effectiveAt: null, minimum: 6 } }))
      state.readPlanFacts = vi.fn(async () => facts())
      return { ok: true, data: { status: 'kept', renewsAt: JAN7 } }
    })
    await press()
    expect(await screen.findByRole('button', { name: 'Cancelar el plan' })).toBeTruthy()
    expect(screen.queryByText(/Tu plan termina/)).toBeNull()
    expect(screen.getByText('Activo')).toBeTruthy()
  })
  it('does not send twice on a double click', async () => {
    await press()
    const b = screen.queryByRole('button', { name: 'Seguir con Negocio' })
    if (b) fireEvent.click(b)
    await waitFor(() => expect(state.keepPlan).toHaveBeenCalled())
    expect(state.keepPlan).toHaveBeenCalledTimes(1)
  })
  it('a refusal is said in our words and nothing is announced', async () => {
    state.keepPlan = vi.fn(async () => ({ ok: false, reason: 'plan_ended', message: 'Server words', minimum: null }))
    await press()
    expect(await screen.findByText('Tu plan ya terminó. Puedes contratar Negocio otra vez.')).toBeTruthy()
    expect(screen.queryByText(/Server words/)).toBeNull()
    expect(state.toastOk).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Seguir con Negocio' })).toBeTruthy()
  })
  it('a closing inmobiliaria gets its own line', async () => {
    state.keepPlan = vi.fn(async () => ({ ok: false, reason: 'closing', message: 'x', minimum: null }))
    await press()
    expect(await screen.findByText('Este plan termina porque la inmobiliaria se está cerrando.')).toBeTruthy()
  })
  it('an unknown failure is the generic line', async () => {
    state.keepPlan = vi.fn(async () => ({ ok: false, reason: 'error', message: 'cus_123 exploded', minimum: null }))
    await press()
    expect(await screen.findByText('No pudimos cambiar el plan. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.queryByText(/cus_123/)).toBeNull()
  })
  it('with «unchanged» (it was not ending after all) it just reads the page again, without announcing a renewal it did not make', async () => {
    state.keepPlan = vi.fn(async () => ({ ok: true, data: { status: 'unchanged', renewsAt: JAN7 } }))
    await press()
    await waitFor(() => expect(state.keepPlan).toHaveBeenCalled())
    await waitFor(() => expect(state.readPlanFacts.mock.calls.length).toBeGreaterThan(1))
    expect(state.toastOk).not.toHaveBeenCalled()
  })
})

describe('a healthy plan has no banner and no SEGUIR CON NEGOCIO', () => {
  it('is the page of F66', async () => {
    renderPage()
    await screen.findByText('IGV incluido · El RUC va en tu recibo')
    expect(screen.queryByRole('button', { name: 'Seguir con Negocio' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Cancelar el plan' })).toBeTruthy()
  })
})
