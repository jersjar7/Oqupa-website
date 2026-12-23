// @vitest-environment jsdom
// ASI-18 — la asistente on the Plan page (concept J43, J45, J46, J47): the add-on card, the plan card's states, «Quitar la
// asistente», «Fin programado», and «aprox. S/. …» beside every US$ amount. Every figure is the server's preview.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const JAN8 = Date.UTC(2027, 0, 8, 17)
const D = 86_400_000
const MEMBERS = ['u1', 'u2', 'u3', 'u4', 'u5'].map((uid, i) => ({ uid, name: `Asesor ${i + 1}`, photoKey: null, role: i === 4 ? 'admin' : 'asesor', attends: true }))
const state = vi.hoisted(() => ({
  sw: { negocioBilling: true, asistenteBilling: true } as Record<string, boolean>,
  holders: [] as string[],
  ending: [] as { uid: string; endsAt: number }[],
  team: null as unknown,
  previewSeats: vi.fn(), previewAsistente: vi.fn(), setAsistente: vi.fn(), readPlanFacts: vi.fn(), toastOk: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => state.toastOk(...a), error: vi.fn() } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'u5' }, user: {} }) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => state.sw[n] === true, useCapabilitySwitch: (n: string) => state.sw[n] === true }))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ on: true, ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }, settled: true, ready: true }),
}))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => ({ usdToPen: 3.75, rateDate: '2026-12-22' }) }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: { plan: 'negocio', seats: 5, used: 5, held: 0, free: 0 }, members: MEMBERS } })),
}))
vi.mock('@/app/features/negocioAsistente/holders', () => ({ readAsistenteHolders: vi.fn(async () => state.holders) }))
vi.mock('@/app/features/negocioAsistente/allocations', () => ({ readEndingHolders: vi.fn(async () => state.ending) }))
vi.mock('@/app/features/asistenteTeam/teamService', () => ({ readTeam: vi.fn(async () => (state.team ? { ok: true, value: state.team } : { ok: false, code: 'x', message: 'x' })) }))
vi.mock('@/app/features/negocio/services/negocioService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/negocio/services/negocioService')>()),
  listCompanyListings: vi.fn(async () => ({ ok: true, listings: [], truncated: false })),
}))
vi.mock('../negocioSeatsService', async (orig) => ({ ...(await orig<typeof import('../negocioSeatsService')>()), previewSeats: (...a: unknown[]) => state.previewSeats(...a) }))
vi.mock('../asistenteAllocationService', async (orig) => ({
  ...(await orig<typeof import('../asistenteAllocationService')>()),
  previewAsistente: (...a: unknown[]) => state.previewAsistente(...a),
  setAsistente: (...a: unknown[]) => state.setAsistente(...a),
}))
vi.mock('../planFactsService', async (orig) => ({ ...(await orig<typeof import('../planFactsService')>()), readPlanFacts: (...a: unknown[]) => state.readPlanFacts(...a) }))

import PlanPage from '../PlanPage'

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderPage = () => render(<MemoryRouter initialEntries={['/app/plan']}><Routes><Route path="/app/plan" element={<PlanPage />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>)

const preview = (over: object) => ({ ok: true, data: { status: 'preview', unitCents: 599, charged: 0, restored: 0, ending: 0, prorationCents: 0, asistenteMonthlyCents: 0, monthlyCents: 2195, renewsAt: JAN8, endsAt: null, quantity: 0, ...over } })
const inv = (id: string, createdMs: number, over: object = {}) => ({
  id, number: id, createdMs, periodStartMs: createdMs, periodEndMs: createdMs + 30 * D, amountCents: 2195, currency: 'usd', status: 'paid', includesAsistente: false,
  pdfUrl: `https://pay.stripe.com/invoice/${id}/pdf`, hostedUrl: null, ...over,
})
const team = (over: object = {}) => ({
  name: 'Sol del Norte', paused: false, week: { from: 'a', to: 'b' }, truncated: false,
  totals: { members: 5, withAsistente: 4, conversations: 118, visits: 30, visitsByAsistente: 21, waiting: 0 },
  members: MEMBERS.map((m) => ({ uid: m.uid, name: m.name, photoKey: null, state: 'not_set_up', whatsapp: { state: 'not_connected', phone: null } })),
  ...over,
})

beforeEach(() => {
  cleanup()
  state.sw = { negocioBilling: true, asistenteBilling: true }
  state.holders = []
  state.ending = []
  state.team = null
  state.toastOk.mockReset()
  state.previewSeats = vi.fn(async () => ({ ok: true, data: { status: 'unchanged', seats: 5, target: 5, prorationCents: 0, monthlyCents: 2195, renewsAt: JAN8, effectiveAt: null, minimum: 1 } }))
  state.previewAsistente = vi.fn(async () => preview({ charged: 5, prorationCents: 2898, asistenteMonthlyCents: 2995, monthlyCents: 5190, quantity: 5 }))
  state.setAsistente = vi.fn(async () => ({ ok: true, data: { status: 'applied', added: [], restored: [], ending: [], endsAt: null, quantity: 0 } }))
  state.readPlanFacts = vi.fn(async () => ({
    ok: true,
    data: {
      state: 'active', keepable: true, seats: 5, negocioCents: 2195, asistenteCents: null, totalCents: 2195, ending: false, renewsAt: JAN8, endsAt: null,
      card: { brand: 'visa', last4: '1111' }, invoices: [inv('in_1', Date.UTC(2026, 11, 8, 17))], retryAt: null, rejected: null,
    },
  }))
})

describe('J43 — the team has not added la asistente', () => {
  it('draws «Agrega la asistente» with the server\'s price for all five and soles beside every dollar amount', async () => {
    renderPage()
    const card = within(await screen.findByRole('region', { name: 'Agrega la asistente' }))
    expect(card.getByText('US$ 29.95')).toBeTruthy()
    expect(card.getByText(/al mes por tus 5 asesores/)).toBeTruthy()
    expect(card.getByText(/aprox\. S\/\. 112\.30 al mes · US\$ 5\.99 por asesor/)).toBeTruthy()
    // asked for every asesor who attends, all by default
    expect(state.previewAsistente).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', add: ['u1', 'u2', 'u3', 'u4', 'u5'] })
  })
  it('the plan card says what Negocio costs per asesor, with soles', async () => {
    renderPage()
    expect(await screen.findByTestId('unit-prices')).toHaveProperty('textContent', 'US$ 9.99 (aprox. S/. 37.50) el primer asesor y US$ 2.99 (aprox. S/. 11.20) cada asesor adicional')
  })
  it('AGREGAR LA ASISTENTE opens «¿Quién tendrá asistente?»', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar la asistente' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/negocio/asistente'))
  })
  it('is not offered while la asistente is not on sale', async () => {
    state.sw = { negocioBilling: true, asistenteBilling: false }
    renderPage()
    await screen.findByText('IGV incluido · El RUC va en tu recibo')
    expect(screen.queryByRole('region', { name: 'Agrega la asistente' })).toBeNull()
  })
  it('still shows the page when the price cannot be read (one asesor\'s list price, no total)', async () => {
    state.previewAsistente = vi.fn(async () => ({ ok: false, reason: 'error', message: '' }))
    renderPage()
    const card = within(await screen.findByRole('region', { name: 'Agrega la asistente' }))
    expect(card.getByText(/US\$ 5\.99 al mes por asesor/)).toBeTruthy()
  })
})

describe('J45 — she is active', () => {
  beforeEach(() => {
    state.holders = ['u1', 'u2', 'u3', 'u4', 'u5']
    state.previewAsistente = vi.fn(async () => preview({ status: 'unchanged', asistenteMonthlyCents: 2995, monthlyCents: 5190, quantity: 5 }))
    state.team = team()
  })
  it('the plan card is «Negocio con asistente» with its parts, and the side card asks each asesor to connect WhatsApp', async () => {
    renderPage()
    const plan = within(await screen.findByRole('region', { name: 'Tu plan' }))
    expect(await plan.findByText('Negocio con asistente')).toBeTruthy()
    expect(plan.getByText('US$ 51.90')).toBeTruthy()
    expect(plan.getByTestId('total-parts').textContent).toBe('Negocio US$ 21.95 + Asistente US$ 29.95')
    const side = within(await screen.findByRole('region', { name: 'Ahora, que cada asesor conecte su WhatsApp' }))
    expect(side.getByText('0 de 5 conectados')).toBeTruthy()
    expect(side.getByRole('link', { name: 'Configurar mi asistente' })).toBeTruthy()
    expect(side.getByRole('link', { name: 'Ir a asistente' })).toBeTruthy()
  })
  it('once someone connected, the side card shows the team\'s numbers', async () => {
    state.team = team({ members: MEMBERS.map((m, i) => ({ uid: m.uid, name: m.name, photoKey: null, state: 'on', whatsapp: { state: i < 2 ? 'connected' : 'not_connected', phone: null } })) })
    renderPage()
    const side = within(await screen.findByRole('region', { name: 'Asistentes de tu equipo' }))
    expect(side.getByText('4 de 5')).toBeTruthy()
    expect(side.getByText('118')).toBeTruthy()
    expect(side.getByText('21')).toBeTruthy()
  })
  it('a charge that is only la asistente\'s days reads «Asistente para 5 asesores · 9 dic – …» with its soles', async () => {
    state.readPlanFacts = vi.fn(async () => ({
      ok: true,
      data: {
        state: 'active', keepable: true, seats: 5, negocioCents: 2195, asistenteCents: 2995, totalCents: 5190, ending: false, renewsAt: JAN8, endsAt: null,
        card: { brand: 'visa', last4: '1111' },
        invoices: [inv('in_2', Date.UTC(2026, 11, 9, 17), { amountCents: 2898, includesAsistente: true, asistenteUnits: 5, periodStartMs: Date.UTC(2026, 11, 9, 17), periodEndMs: Date.UTC(2027, 0, 7, 17) }), inv('in_1', Date.UTC(2026, 11, 8, 17))],
        retryAt: null, rejected: null,
      },
    }))
    renderPage()
    const rows = within(await screen.findByRole('region', { name: 'Pagos y recibos' })).getAllByRole('row').slice(1)
    expect(within(rows[0]!).getByText(/Asistente para 5 asesores · 9 dic – 6 ene/)).toBeTruthy()
    expect(within(rows[0]!).getByText('US$ 28.98')).toBeTruthy()
    expect(within(rows[0]!).getByText('aprox. S/. 108.70')).toBeTruthy()
    expect(within(rows[1]!).getByText(/Oqupa Negocio · /)).toBeTruthy()
  })
  it('coming back from «Agregar la asistente» says «Listo. Tu equipo ya tiene la asistente.» once', async () => {
    render(<MemoryRouter initialEntries={[{ pathname: '/app/plan', state: { asistenteAdded: true } }]}><Routes><Route path="/app/plan" element={<PlanPage />} /></Routes></MemoryRouter>)
    await screen.findByText('Negocio con asistente')
    expect(state.toastOk).toHaveBeenCalledTimes(1)
    expect(state.toastOk).toHaveBeenCalledWith('Listo. Tu equipo ya tiene la asistente.')
  })
})

describe('J46 — Quitar la asistente', () => {
  beforeEach(() => {
    state.holders = ['u1', 'u2', 'u3', 'u4', 'u5']
    state.team = team()
    state.previewAsistente = vi.fn(async (p: { remove?: string[] }) => (p.remove
      ? preview({ ending: 5, endsAt: JAN8, monthlyCents: 2195, quantity: 0 })
      : preview({ status: 'unchanged', asistenteMonthlyCents: 2995, monthlyCents: 5190, quantity: 5 })))
  })
  it('says until when she keeps answering and what the plan costs after, with soles, then removes once', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar la asistente' }))
    const d = within(await screen.findByRole('dialog'))
    expect(await d.findByText(/siguen respondiendo hasta el 8 ene/)).toBeTruthy()
    expect(d.getByText(/US\$ 21\.95 al mes \(aprox\. S\/\. 82\.30\)/)).toBeTruthy()
    expect(d.getByText('Tus conversaciones y visitas se quedan guardadas.')).toBeTruthy()
    const go = d.getByRole('button', { name: 'Quitar la asistente' })
    fireEvent.click(go); fireEvent.click(go)
    await waitFor(() => expect(state.setAsistente).toHaveBeenCalledTimes(1))
    expect(state.setAsistente).toHaveBeenCalledWith(expect.objectContaining({ inmId: 'inmAaaaa11', remove: ['u1', 'u2', 'u3', 'u4', 'u5'], requestId: expect.any(String) }))
  })
  it('MANTENER LA ASISTENTE closes it and changes nothing', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar la asistente' }))
    const d = within(await screen.findByRole('dialog'))
    fireEvent.click(await d.findByRole('button', { name: 'Mantener la asistente' }))
    expect(state.setAsistente).not.toHaveBeenCalled()
  })
  it('a refused removal says so in fixed words', async () => {
    state.setAsistente = vi.fn(async () => ({ ok: false, reason: 'busy', message: 'raw server text' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar la asistente' }))
    const d = within(await screen.findByRole('dialog'))
    await d.findByText(/siguen respondiendo/)
    fireEvent.click(d.getByRole('button', { name: 'Quitar la asistente' }))
    expect(await d.findByText('Estamos aplicando otro cambio. Inténtalo en un momento.')).toBeTruthy()
    expect(screen.queryByText('raw server text')).toBeNull()
  })
})

describe('J47 — Fin programado', () => {
  beforeEach(() => {
    state.holders = []
    state.ending = ['u1', 'u2', 'u3', 'u4', 'u5'].map((uid) => ({ uid, endsAt: JAN8 }))
    state.team = team()
    state.previewAsistente = vi.fn(async () => preview({ status: 'preview', restored: 5, asistenteMonthlyCents: 2995, monthlyCents: 5190, quantity: 5 }))
  })
  it('a banner with the end date, the chip, the paid total, and the next charge as Negocio only', async () => {
    renderPage()
    const banner = within(await screen.findByTestId('asistente-ending-banner'))
    expect(banner.getByText('La asistente termina el 8 ene')).toBeTruthy()
    expect(banner.getByText('Hasta ese día las asistentes siguen respondiendo.')).toBeTruthy()
    const plan = within(screen.getByRole('region', { name: 'Tu plan' }))
    expect(plan.getByText('HASTA EL 8 ENE', { exact: false })).toBeTruthy()
    expect(plan.getByText('US$ 51.90')).toBeTruthy()
    expect(plan.getByText(/8 ene · US\$ 21\.95 \(Negocio\)/)).toBeTruthy()
    expect(plan.queryByRole('button', { name: 'Quitar la asistente' })).toBeNull()
  })
  it('SEGUIR CON LA ASISTENTE puts her back (free: the same asesores, nothing removed)', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir con la asistente' }))
    await waitFor(() => expect(state.setAsistente).toHaveBeenCalledWith(expect.objectContaining({ inmId: 'inmAaaaa11', add: ['u1', 'u2', 'u3', 'u4', 'u5'], requestId: expect.any(String) })))
    expect(state.setAsistente.mock.calls[0]![0].remove).toBeUndefined()
  })
})
