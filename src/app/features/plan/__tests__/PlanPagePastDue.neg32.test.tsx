// @vitest-environment jsdom
// NEG-32 (H1 w-plan) — the Plan page while a payment is pending: «No pudimos cobrar tu plan» with CAMBIAR TARJETA (Stripe's own
// card page), the badge «Pago pendiente», one card «Negocio y Asistente» with its two lines, «Nuevo intento de cobro», and the
// rejected charge in «Pagos y recibos» without a receipt. Every figure is the server's own `plan` read: no preview is asked
// (the server refuses them all while a payment is pending). Plans that ended go to «Renueva tu plan».
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const FEB8 = Date.UTC(2027, 1, 8, 17)
const FEB11 = Date.UTC(2027, 1, 11, 17)
const D = 86_400_000
const MEMBERS = [
  { uid: 'u1', name: 'Lucía Paredes', photoKey: null, role: 'asesor', attends: true },
  { uid: 'u3', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true },
]
const state = vi.hoisted(() => ({
  places: { plan: 'negocio', seats: 5, used: 5, held: 0, free: 0 } as { plan: string; seats: number; used: number; held: number; free: number },
  previewSeats: vi.fn(),
  previewAsistente: vi.fn(),
  readPlanFacts: vi.fn(),
  openStripePage: vi.fn(),
  openPage: vi.fn(),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'u3' }, user: {} }) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => true, useCapabilitySwitch: () => true }))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ on: true, ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }, settled: true, ready: true }),
}))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => ({ usdToPen: 3.75, rateDate: '2026-12-22' }) }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: state.places, members: MEMBERS } })),
}))
vi.mock('@/app/features/asistenteTeam/teamService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/asistenteTeam/teamService')>()),
  readTeam: vi.fn(async () => ({ ok: true, value: {
    name: 'Sol del Norte', week: { from: '2027-02-01', to: '2027-02-07' }, paused: false,
    totals: { members: 5, withAsistente: 4, conversations: 236, visits: 41, visitsByAsistente: 41, waiting: 0 },
    members: [{ uid: 'u1', name: 'Lucía Paredes', photoKey: null, you: false, state: 'on', enabled: true, canSwitch: true, whatsapp: { state: 'connected', phone: null }, calendar: { state: 'connected' }, week: null, hours: null, remind: null }],
    truncated: false,
  } })),
}))
vi.mock('@/app/features/negocioAsistente/holders', () => ({ readAsistenteHolders: vi.fn(async () => ['u1', 'u3']) }))
vi.mock('@/app/features/negocio/services/negocioService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/negocio/services/negocioService')>()),
  listCompanyListings: vi.fn(async () => ({ ok: true, listings: [], truncated: false })),
}))
vi.mock('../negocioSeatsService', async (orig) => ({
  ...(await orig<typeof import('../negocioSeatsService')>()),
  previewSeats: (...a: unknown[]) => state.previewSeats(...a),
  openStripePage: (...a: unknown[]) => state.openStripePage(...a),
}))
vi.mock('../asistenteAllocationService', async (orig) => ({ ...(await orig<typeof import('../asistenteAllocationService')>()), previewAsistente: (...a: unknown[]) => state.previewAsistente(...a) }))
vi.mock('../planFactsService', async (orig) => ({ ...(await orig<typeof import('../planFactsService')>()), readPlanFacts: (...a: unknown[]) => state.readPlanFacts(...a) }))
vi.mock('@/app/features/negocioActivar/negocioCheckoutService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/negocioActivar/negocioCheckoutService')>()),
  openCheckoutPage: (u: string) => state.openPage(u),
}))

import PlanPage from '../PlanPage'

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderAt = () => render(
  <MemoryRouter initialEntries={['/app/plan']}>
    <Routes>
      <Route path="/app/plan" element={<PlanPage />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const inv = (id: string, createdMs: number) => ({
  id, number: id, createdMs, periodStartMs: createdMs, periodEndMs: createdMs + 31 * D, amountCents: 2195, currency: 'usd', status: 'paid', includesAsistente: false,
  pdfUrl: `https://pay.stripe.com/invoice/${id}/pdf`, hostedUrl: null,
})
const pastDue = (over: object = {}) => ({
  ok: true as const,
  data: {
    state: 'past_due', keepable: false, seats: 5, negocioCents: 2195, asistenteCents: 2995, totalCents: 5190, ending: false, renewsAt: FEB8, endsAt: null,
    card: { brand: 'visa', last4: '1111' }, invoices: [inv('in_1', Date.UTC(2027, 0, 8, 17))],
    retryAt: FEB11, rejected: { id: 'in_2', createdMs: FEB8, periodStartMs: FEB8, periodEndMs: FEB8 + 28 * D, amountCents: 5190, includesAsistente: true },
    ...over,
  },
})

beforeEach(() => {
  cleanup()
  state.places = { plan: 'negocio', seats: 5, used: 5, held: 0, free: 0 }
  state.previewSeats = vi.fn(async () => ({ ok: false, reason: 'payment_pending', message: '', minimum: null }))
  state.previewAsistente = vi.fn(async () => ({ ok: false, reason: 'payment_pending', message: '', minimum: null }))
  state.readPlanFacts = vi.fn(async () => pastDue())
  state.openStripePage = vi.fn(async (p: { flow: string }) => ({ ok: true, url: `https://billing.stripe.com/p/session/${p.flow}` }))
  state.openPage = vi.fn()
})

describe('ASI-19 · Asistente · pago rechazado (J51)', () => {
  const FEB22 = Date.UTC(2027, 1, 22, 17)
  it('the banner names the day she must change the card by, because the asistentes keep answering until then', async () => {
    state.readPlanFacts = vi.fn(async () => pastDue({ graceUntil: FEB22 }))
    renderAt()
    const banner = await screen.findByTestId('past-due-banner')
    expect(within(banner).getByText('No pudimos cobrar tu plan')).toBeTruthy()
    expect(within(banner).getByText('Actualiza tu tarjeta antes del 22 feb para que las asistentes sigan respondiendo.')).toBeTruthy()
    expect(within(banner).getByRole('button', { name: 'Cambiar tarjeta' })).toBeTruthy()
  })

  it('without la asistente on the plan the banner keeps its Negocio words, even with a date', async () => {
    state.readPlanFacts = vi.fn(async () => pastDue({ graceUntil: FEB22, asistenteCents: null }))
    const holders = await import('@/app/features/negocioAsistente/holders')
    vi.mocked(holders.readAsistenteHolders).mockResolvedValueOnce([])
    renderAt()
    const banner = await screen.findByTestId('past-due-banner')
    expect(within(banner).getByText('Actualiza tu tarjeta para seguir usando las herramientas de tu equipo.')).toBeTruthy()
  })

  it('with la asistente the page still shows «Asistentes de tu equipo» beside the plan (they keep answering)', async () => {
    state.readPlanFacts = vi.fn(async () => pastDue({ graceUntil: FEB22 }))
    renderAt()
    await screen.findByTestId('past-due-banner')
    const card = await screen.findByRole('region', { name: 'Asistentes de tu equipo' })
    expect(within(card).getByText('236')).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'Ir a Asistente' })).toBeTruthy()
  })

  it('every US$ amount of the page, the rejected one included, has its soles line', async () => {
    state.readPlanFacts = vi.fn(async () => pastDue({ graceUntil: FEB22 }))
    renderAt()
    const row = await screen.findByTestId('rejected-row')
    expect(within(row).getByText(/US\$ 51\.90 · rechazado/)).toBeTruthy()
    expect(within(row).getByText(/aprox\. S\/\. 194\.60/)).toBeTruthy()
  })
})

describe('Plan · pago pendiente (H1)', () => {
  it('says what happened, with CAMBIAR TARJETA that opens Stripe\'s card page', async () => {
    renderAt()
    const banner = await screen.findByTestId('past-due-banner')
    expect(within(banner).getByText('No pudimos cobrar tu plan')).toBeTruthy()
    expect(within(banner).getByText('Actualiza tu tarjeta para seguir usando las herramientas de tu equipo.')).toBeTruthy()
    fireEvent.click(within(banner).getByRole('button', { name: 'Cambiar tarjeta' }))
    await waitFor(() => expect(state.openPage).toHaveBeenCalledWith('https://billing.stripe.com/p/session/card'))
    expect(state.openStripePage).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', flow: 'card' })
  })

  it('one card «Negocio y Asistente» with the badge, the total, the two lines, the retry date and the card', async () => {
    renderAt()
    await screen.findByTestId('past-due-banner')
    const plan = screen.getByRole('region', { name: 'Tu plan' })
    expect(within(plan).getByText('Negocio y Asistente')).toBeTruthy()
    expect(within(plan).getByText('Pago pendiente')).toBeTruthy()
    expect(within(plan).getByText('US$ 51.90')).toBeTruthy()
    expect(within(plan).getByText(/aprox\. S\/\. 194\.60/)).toBeTruthy()
    expect(within(plan).getByText('Negocio · 5 lugares')).toBeTruthy()
    expect(within(plan).getByText('US$ 21.95')).toBeTruthy()
    expect(within(plan).getByText('US$ 29.95')).toBeTruthy()
    expect(within(plan).getByText('Nuevo intento de cobro')).toBeTruthy()
    expect(within(plan).getByText('11 feb')).toBeTruthy()
    expect(within(plan).getByText('Visa •••• 1111')).toBeTruthy()
    // Places cannot change while a payment is pending: the way is Equipo, not the dialog.
    expect(within(plan).getByRole('link', { name: 'Cambiar en Equipo' }).getAttribute('href')).toBe('/app/inmobiliaria/equipo')
    expect(within(plan).queryByRole('button', { name: 'Cambiar lugares' })).toBeNull()
  })

  it('lists the rejected charge without a receipt, above the paid ones', async () => {
    renderAt()
    const row = await screen.findByTestId('rejected-row')
    expect(within(row).getByText('8 feb')).toBeTruthy()
    expect(within(row).getByText(/US\$ 51\.90 · rechazado/)).toBeTruthy()
    expect(within(row).getByText('Sin recibo')).toBeTruthy()
    expect(within(row).queryByRole('link')).toBeNull()
    const card = screen.getByRole('region', { name: 'Pagos y recibos' })
    expect(within(card).getAllByRole('link', { name: 'Recibo PDF' })).toHaveLength(1)
  })

  it('asks for no preview (the server refuses them all) and never offers SEGUIR CON NEGOCIO', async () => {
    renderAt()
    await screen.findByTestId('past-due-banner')
    expect(state.previewSeats).not.toHaveBeenCalled()
    expect(state.previewAsistente).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Seguir con Negocio' })).toBeNull()
  })

  it('without a scheduled retry the row is left out, never invented', async () => {
    state.readPlanFacts = vi.fn(async () => pastDue({ retryAt: null }))
    renderAt()
    await screen.findByTestId('past-due-banner')
    expect(screen.queryByText('Nuevo intento de cobro')).toBeNull()
  })

  it('a healthy plan has no banner, no badge and no rejected row', async () => {
    state.readPlanFacts = vi.fn(async () => pastDue({ state: 'active', retryAt: null, rejected: null }))
    state.previewSeats = vi.fn(async () => ({ ok: true, data: { status: 'unchanged', seats: 5, target: 5, prorationCents: 0, monthlyCents: 2195, renewsAt: FEB8, effectiveAt: null, minimum: 5 } }))
    state.previewAsistente = vi.fn(async () => ({ ok: true, data: { status: 'unchanged', unitCents: 599, charged: 0, restored: 0, ending: 0, prorationCents: 0, asistenteMonthlyCents: 2995, monthlyCents: 5190, renewsAt: FEB8, endsAt: null, quantity: 2 } }))
    renderAt()
    await screen.findByText('IGV incluido · El RUC va en tu recibo')
    expect(screen.queryByTestId('past-due-banner')).toBeNull()
    expect(screen.queryByText('Pago pendiente')).toBeNull()
    expect(screen.queryByTestId('rejected-row')).toBeNull()
  })

  it('a plan that ended goes to «Renueva tu plan»', async () => {
    state.places = { plan: 'paused', seats: 5, used: 5, held: 0, free: 0 }
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/negocio/activar'))
  })
})
