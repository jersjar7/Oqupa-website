// @vitest-environment jsdom
// PLN-01 — the Plan page while healthy (concept F66–F73, Web PDF pp. 380–387): the total with IGV and its parts, places in
// use / held / free with CAMBIAR, the next charge, Cambiar tarjeta (Stripe's page), ¿Cancelar Oqupa Negocio?. Every amount is
// the server's preview; «aprox. S/. …» sits beside each total.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const JAN7 = Date.UTC(2027, 0, 7, 17)
const MEMBERS = [
  { uid: 'u1', name: 'Lucía Paredes', photoKey: null, role: 'asesor', attends: true },
  { uid: 'u2', name: 'Diego Ramírez', photoKey: null, role: 'asesor', attends: true },
  { uid: 'u3', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true },
]
const state = vi.hoisted(() => ({
  sw: { negocioBilling: true } as Record<string, boolean | 'loading'>,
  ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as unknown,
  settled: true,
  places: { plan: 'negocio', seats: 7, used: 5, held: 1, free: 1 } as { plan: string; seats: number; used: number; held: number; free: number },
  holders: ['u1', 'u2'] as string[],
  listings: 42 as number | null,
  rate: 3.75 as number | null,
  previewSeats: vi.fn(),
  previewAsistente: vi.fn(),
  setSeats: vi.fn(),
  cancelReduction: vi.fn(),
  openStripePage: vi.fn(),
  openPage: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => state.sw[n] ?? false,
  useCapabilitySwitch: (n: string) => state.sw[n] === true,
}))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: state.ctx, settled: state.settled, ready: state.settled }) }))
vi.mock('@/lib/fxRate', async (orig) => ({
  ...(await orig<typeof import('@/lib/fxRate')>()),
  useFxRate: () => (state.rate ? { usdToPen: state.rate, rateDate: '2026-12-22' } : null),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: state.places, members: MEMBERS } })),
}))
vi.mock('@/app/features/negocioAsistente/holders', () => ({ readAsistenteHolders: vi.fn(async () => state.holders) }))
vi.mock('@/app/features/negocio/services/negocioService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/negocio/services/negocioService')>()),
  listCompanyListings: vi.fn(async () => (state.listings === null ? { ok: false, thrown: true, code: 'error', reason: null, message: '', extra: {} } : { ok: true, listings: Array.from({ length: state.listings }, (_, i) => ({ id: `l${i}`, status: 'active', aTuCargo: false })), truncated: false })),
}))
vi.mock('../negocioSeatsService', async (orig) => ({
  ...(await orig<typeof import('../negocioSeatsService')>()),
  previewSeats: (...a: unknown[]) => state.previewSeats(...a),
  setSeats: (...a: unknown[]) => state.setSeats(...a),
  cancelReduction: (...a: unknown[]) => state.cancelReduction(...a),
  openStripePage: (...a: unknown[]) => state.openStripePage(...a),
}))
vi.mock('../asistenteAllocationService', async (orig) => ({
  ...(await orig<typeof import('../asistenteAllocationService')>()),
  previewAsistente: (...a: unknown[]) => state.previewAsistente(...a),
}))
vi.mock('@/app/features/negocioActivar/negocioCheckoutService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/negocioActivar/negocioCheckoutService')>()),
  openCheckoutPage: (u: string) => state.openPage(u),
}))

import PlanPage from '../PlanPage'

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderAt = () => render(
  <MemoryRouter initialEntries={['/app/plan']}>
    <Routes>
      <Route path="/app/plan" element={<PlanPage />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const ready = () => screen.findByText('IGV incluido · El RUC va en tu recibo')

// What the server's previews say for 7 places and two asistentes (Negocio US$ 27.93 + asistente US$ 11.98).
const seatsPreview = (target: number, pending = false) => {
  const monthlyCents = 999 + (target - 1) * 299
  const status = target === 7 && !pending ? 'unchanged' : 'preview'
  return { ok: true, data: { status, seats: 7, target, prorationCents: target > 7 ? (target - 7) * 203 : 0, monthlyCents, renewsAt: JAN7, effectiveAt: target < 7 ? JAN7 : null, minimum: 6 } }
}

beforeEach(() => {
  cleanup()
  try { window.sessionStorage.clear() } catch { /* none */ }
  state.sw = { negocioBilling: true }
  state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
  state.settled = true
  state.places = { plan: 'negocio', seats: 7, used: 5, held: 1, free: 1 }
  state.holders = ['u1', 'u2']
  state.listings = 42
  state.rate = 3.75
  state.previewSeats = vi.fn(async (p: { seats: number }) => seatsPreview(p.seats))
  state.previewAsistente = vi.fn(async () => ({ ok: true, data: { status: 'unchanged', unitCents: 599, charged: 0, restored: 0, ending: 0, prorationCents: 0, asistenteMonthlyCents: 1198, monthlyCents: 3991, renewsAt: JAN7, endsAt: null, quantity: 2 } }))
  state.setSeats = vi.fn(async (p: { seats: number }) => ({ ok: true, data: { status: p.seats > 7 ? 'increased' : 'scheduled', seats: p.seats > 7 ? p.seats : 7, seatsNext: p.seats > 7 ? null : p.seats, effectiveAt: JAN7 } }))
  state.cancelReduction = vi.fn(async () => ({ ok: true, data: { status: 'kept', seats: 7, seatsNext: null, effectiveAt: null } }))
  state.openStripePage = vi.fn(async (p: { flow: string }) => ({ ok: true, url: `https://billing.stripe.com/p/session/${p.flow}` }))
  state.openPage = vi.fn()
})

describe('Plan — who gets here', () => {
  it('is Página no encontrada while negocioBilling is off', async () => {
    state.sw = { negocioBilling: false }
    renderAt()
    expect(await screen.findByRole('heading', { name: 'Página no encontrada' })).toBeTruthy()
  })
  it('shows nothing while the switch is loading', () => {
    state.sw = { negocioBilling: 'loading' }
    expect(renderAt().container.textContent).toBe('')
  })
  it('sends a member who is not an admin to her Resumen', async () => {
    state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
  it('sends a company without Negocio to Activar Negocio', async () => {
    state.places = { plan: 'gratis', seats: 1, used: 1, held: 0, free: 0 }
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/negocio/activar'))
  })
})

describe('Plan al día (F66)', () => {
  it('shows the total with IGV, its parts, the places, the next charge — all from the server', async () => {
    renderAt()
    await ready()
    expect(screen.getByText('Negocio y Asistente')).toBeTruthy()
    expect(screen.getByText('Activo')).toBeTruthy()
    expect(screen.getByText('US$ 39.91')).toBeTruthy()
    expect(screen.getByText(/al mes · aprox\. S\/\. 149\.70/)).toBeTruthy()
    expect(screen.getByText('Negocio · 7 lugares')).toBeTruthy()
    expect(screen.getByText('US$ 27.93')).toBeTruthy()
    expect(screen.getByText('Asistente · Lucía y Diego')).toBeTruthy()
    expect(screen.getByText('US$ 11.98')).toBeTruthy()
    expect(screen.getByText('5 en uso · 1 guardado · 1 libre')).toBeTruthy()
    expect(screen.getByText('7 de enero')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cambiar lugares' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cambiar tarjeta' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar el plan' })).toBeTruthy()
    // The total is the server's, never added up here.
    expect(state.previewSeats).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', seats: 7 })
  })
  it('is only «Negocio», without the asistente line, when nobody has her', async () => {
    state.holders = []
    renderAt()
    await ready()
    expect(screen.getByText('Negocio')).toBeTruthy()
    expect(screen.getByText('US$ 27.93', { selector: 'p, span, div' })).toBeTruthy()
    expect(screen.queryByText(/Asistente ·/)).toBeNull()
    expect(state.previewAsistente).not.toHaveBeenCalled()
  })
  it('leaves out the soles line when there is no rate', async () => {
    state.rate = null
    renderAt()
    await ready()
    expect(screen.queryByText(/aprox\./)).toBeNull()
  })
  it('says so when the numbers cannot be read, with a way to try again', async () => {
    state.previewSeats = vi.fn(async () => ({ ok: false, reason: 'error', message: 'x', minimum: null }))
    renderAt()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
  it('opens Stripe\'s own page for the card', async () => {
    renderAt()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar tarjeta' }))
    await waitFor(() => expect(state.openPage).toHaveBeenCalledWith('https://billing.stripe.com/p/session/card'))
    expect(state.openStripePage).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', flow: 'card' })
  })
  it('says it in our own Spanish when Stripe\'s page cannot be opened', async () => {
    state.openStripePage = vi.fn(async () => ({ ok: false, reason: 'error', message: 'Stripe exploded', minimum: null }))
    renderAt()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar tarjeta' }))
    expect(await screen.findByText('No pudimos cambiar el plan. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.queryByText(/Stripe exploded/)).toBeNull()
  })
})

describe('Lugares de tu plan (F70–F72)', () => {
  const open = async () => { renderAt(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Cambiar lugares' })); return screen.findByRole('dialog') }

  it('opens at one place more with the server\'s new total and the prorated part (F70)', async () => {
    const d = within(await open())
    expect(await d.findByText('US$ 42.90')).toBeTruthy()
    expect(d.getByText('Hoy: 7 lugares · 5 en uso · 1 guardado para una invitación · 1 libre')).toBeTruthy()
    expect((d.getByLabelText('Lugares') as HTMLInputElement).value).toBe('8')
    expect(d.getByText('Negocio · 8 lugares')).toBeTruthy()
    expect(d.getByText('US$ 30.92')).toBeTruthy()
    expect(d.getByText('Asistente · Lucía y Diego')).toBeTruthy()
    expect(d.getByText('Al mes, desde el 7 de enero')).toBeTruthy()
    expect(d.getByText(/aprox\. S\/\. 160\.90 · IGV incluido/)).toBeTruthy()
    expect(d.getByText(/Hoy no pagas nada\./)).toBeTruthy()
    expect(d.getByText(/US\$ 2\.03/)).toBeTruthy()
    expect(d.getByText(/Ya tienes 1 libre para invitar/)).toBeTruthy()
    expect(state.previewSeats).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', seats: 8 })
  })
  it('adds one place with one request, then closes and reads the page again', async () => {
    const d = within(await open())
    await d.findByText('US$ 42.90')
    fireEvent.click(d.getByRole('button', { name: 'Agregar 1 lugar' }))
    await waitFor(() => expect(state.setSeats).toHaveBeenCalledTimes(1))
    expect(state.setSeats.mock.calls[0]![0]).toMatchObject({ inmId: 'inmAaaaa11', seats: 8 })
    expect(String(state.setSeats.mock.calls[0]![0].requestId).length).toBeGreaterThan(7)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(state.previewSeats.mock.calls.filter((c) => c[0].seats === 7).length).toBeGreaterThan(1)
  })
  it('shows one place fewer from the next charge (F71)', async () => {
    const d = within(await open())
    await d.findByText('US$ 42.90')
    fireEvent.click(d.getByRole('button', { name: 'Quitar un lugar' }))
    fireEvent.click(d.getByRole('button', { name: 'Quitar un lugar' }))
    expect(await d.findByText('US$ 36.92')).toBeTruthy()
    expect(d.getByText('Negocio · 6 lugares')).toBeTruthy()
    expect(d.getByText(/Desde el 7 de enero pagas el precio nuevo\. El lugar libre deja de estar en tu plan\./)).toBeTruthy()
    expect(d.queryByText(/Ya tienes/)).toBeNull()
    fireEvent.click(d.getByRole('button', { name: 'Quitar 1 lugar' }))
    await waitFor(() => expect(state.setSeats).toHaveBeenCalledTimes(1))
    expect(state.setSeats.mock.calls[0]![0].seats).toBe(6)
  })
  it('stops at the floor and says why, with a way to Equipo (F72)', async () => {
    const d = within(await open())
    await d.findByText('US$ 42.90')
    const minus = d.getByRole('button', { name: 'Quitar un lugar' })
    fireEvent.click(minus); fireEvent.click(minus)
    expect(d.queryByText(/es lo mínimo hoy/)).toBeNull()
    fireEvent.click(minus) // already at 6, the floor
    expect(d.getByText(/6 es lo mínimo hoy: 5 personas atienden y 1 invitación tiene un lugar guardado/)).toBeTruthy()
    expect((d.getByLabelText('Lugares') as HTMLInputElement).value).toBe('6')
    expect(minus.getAttribute('aria-disabled')).toBe('true')
    expect(d.getByRole('link', { name: 'Ir a Equipo' }).getAttribute('href')).toBe('/app/inmobiliaria/equipo')
  })
  it('shows the server\'s refusal in our own words and keeps the sheet open', async () => {
    state.setSeats = vi.fn(async () => ({ ok: false, reason: 'busy', message: 'Server says busy', minimum: null }))
    const d = within(await open())
    await d.findByText('US$ 42.90')
    fireEvent.click(d.getByRole('button', { name: 'Agregar 1 lugar' }))
    expect(await d.findByText('Estamos aplicando otro cambio. Inténtalo en un momento.')).toBeTruthy()
    expect(screen.queryByText(/Server says busy/)).toBeNull()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
  it('does not send twice on a double click', async () => {
    const d = within(await open())
    await d.findByText('US$ 42.90')
    const b = d.getByRole('button', { name: 'Agregar 1 lugar' })
    fireEvent.click(b); fireEvent.click(b)
    await waitFor(() => expect(state.setSeats).toHaveBeenCalled())
    expect(state.setSeats).toHaveBeenCalledTimes(1)
  })
})

describe('¿Cancelar Oqupa Negocio? (F67)', () => {
  const open = async () => { renderAt(); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Cancelar el plan' })); return within(await screen.findByRole('dialog')) }

  it('says the date, what pauses (la asistente included) and what stays', async () => {
    const d = await open()
    expect(d.getByRole('heading', { name: '¿Cancelar Oqupa Negocio?' })).toBeTruthy()
    expect(d.getByText('Sol del Norte · Negocio y Asistente')).toBeTruthy()
    expect(d.getByText(/Todo sigue igual hasta el/)).toBeTruthy()
    expect(d.getByText('7 de enero')).toBeTruthy()
    expect(d.getByText(/Puedes deshacerlo hasta ese día/)).toBeTruthy()
    expect(d.getByText('Desde el 7 de enero se pausan')).toBeTruthy()
    expect(d.getByText('Sumar asesores. Los 5 que atienden siguen en el equipo.')).toBeTruthy()
    expect(d.getByText('La asistente de Lucía y Diego. Se detiene ese día, junto con el plan.')).toBeTruthy()
    expect(d.getByText('Sigue igual')).toBeTruthy()
    expect(d.getByText('Tus 42 propiedades, cada una con sus números.')).toBeTruthy()
  })
  it('has no asistente line, and says «Negocio», when nobody has her', async () => {
    state.holders = []
    const d = await open()
    expect(d.getByText('Sol del Norte · Negocio')).toBeTruthy()
    expect(d.queryByText(/La asistente de/)).toBeNull()
  })
  it('drops the count of properties when it cannot be read', async () => {
    state.listings = null
    const d = await open()
    expect(d.getByText('Tus propiedades, cada una con sus números.')).toBeTruthy()
  })
  it('VOLVER closes it and changes nothing', async () => {
    const d = await open()
    fireEvent.click(d.getByRole('button', { name: 'Volver' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(state.openStripePage).not.toHaveBeenCalled()
  })
  it('CANCELAR EL PLAN goes on to Stripe\'s own confirmation (one step before it, in our words)', async () => {
    const d = await open()
    fireEvent.click(d.getByRole('button', { name: 'Cancelar el plan' }))
    await waitFor(() => expect(state.openPage).toHaveBeenCalledWith('https://billing.stripe.com/p/session/cancel'))
    expect(state.openStripePage).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', flow: 'cancel' })
  })
  it('says what to do first when a reduction of places is waiting', async () => {
    state.openStripePage = vi.fn(async () => ({ ok: false, reason: 'reduction_waiting', message: 'x', minimum: null }))
    const d = await open()
    fireEvent.click(d.getByRole('button', { name: 'Cancelar el plan' }))
    expect(await d.findByText('Antes de cancelar, toca Deshacer en la baja de lugares que está esperando.')).toBeTruthy()
  })
})

describe('A reduction of places that waits for the period end', () => {
  // seats 7 billed; the server counts the free places against the 6 that will remain.
  beforeEach(() => { state.places = { plan: 'negocio', seats: 7, used: 5, held: 1, free: 0 } })

  it('is told, and can be undone with the server\'s cancelReduction', async () => {
    renderAt()
    await ready()
    expect(screen.getByText(/Bajan a 6 lugares el 7 de enero/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(state.cancelReduction).toHaveBeenCalledTimes(1))
    expect(state.cancelReduction.mock.calls[0]![0]).toMatchObject({ inmId: 'inmAaaaa11' })
  })
  it('says nothing when no reduction waits', async () => {
    state.places = { plan: 'negocio', seats: 7, used: 5, held: 1, free: 1 }
    renderAt()
    await ready()
    expect(screen.queryByText(/Bajan a/)).toBeNull()
  })
})

describe('A plan that is ending', () => {
  beforeEach(() => { state.previewSeats = vi.fn(async () => ({ ok: false, reason: 'plan_ending', message: 'x', minimum: null })) })

  it('tells that the plan ends and drops «Cancelar el plan»', async () => {
    renderAt()
    expect(await screen.findByText('Tu plan termina pronto')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancelar el plan' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Cambiar tarjeta' })).toBeTruthy()
  })
  it('uses the date and amounts last read from the server when it has them', async () => {
    window.sessionStorage.setItem('oqupa.plan.last.inmAaaaa11', JSON.stringify({ renewsAt: JAN7, totalCents: 3991, negocioCents: 2793, asistenteCents: 1198 }))
    renderAt()
    expect(await screen.findByText('Tu plan termina el 7 de enero')).toBeTruthy()
    expect(screen.getByText('Termina el 7 ene')).toBeTruthy()
    expect(screen.getByText('US$ 39.91')).toBeTruthy()
    expect(screen.getByText(/Ninguno · termina el 7 de enero/)).toBeTruthy()
  })
})
