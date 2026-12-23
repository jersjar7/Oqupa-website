// @vitest-environment jsdom
// NEG-32 (H5 w-renew) — «Renueva tu plan»: where RENOVAR NEGOCIO lands once the plan ended. Places start at the people who
// attend today and never go below them; the total has IGV inside; what comes back; «Hoy pagas …»; one step.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const state = vi.hoisted(() => ({
  sw: true as boolean | 'loading',
  ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as unknown,
  settled: true,
  plan: 'gratis' as 'gratis' | 'negocio' | 'paused',
  used: 5,
  held: 0,
  teamOk: true,
  legal: { ruc: '20601234567', legalName: 'SOL DEL NORTE INMOBILIARIA S.A.C.' } as { ruc: string | null; legalName: string | null } | null,
  rate: 3.75 as number | null,
  checkout: vi.fn(),
  open: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.sw, useCapabilitySwitch: () => state.sw === true }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: state.ctx, settled: state.settled, ready: state.settled }) }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useOwnPhotoRef: () => null }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { name: 'Carla Zapata' }, firebaseUser: { uid: 'u1' } }; return sel ? sel(s) : s } }))
vi.mock('@/lib/fxRate', async (orig) => ({
  ...(await orig<typeof import('@/lib/fxRate')>()),
  useFxRate: () => (state.rate ? { usdToPen: state.rate, rateDate: '2026-12-22' } : null),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  readTeam: vi.fn(async () => (state.teamOk
    ? { ok: true, team: { name: 'Sol del Norte', places: { plan: state.plan, seats: 7, used: state.used, held: state.held, free: 2 } } }
    : { ok: false, code: 'x', message: 'x' })),
}))
vi.mock('../companyLegal', () => ({ readCompanyLegal: vi.fn(async () => state.legal) }))
vi.mock('../negocioCheckoutService', async (orig) => ({
  ...(await orig<typeof import('../negocioCheckoutService')>()),
  startNegocioCheckout: (...a: unknown[]) => state.checkout(...a),
  openCheckoutPage: (u: string) => state.open(u),
}))

import NegocioActivarPage from '../NegocioActivarPage'

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderAt = (url = '/negocio/activar') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/negocio/activar" element={<NegocioActivarPage />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const ready = () => screen.findByRole('heading', { name: 'Renueva tu plan' })

beforeEach(() => {
  cleanup()
  state.sw = true
  state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
  state.settled = true
  state.plan = 'gratis'; state.used = 5; state.held = 0; state.teamOk = true
  state.legal = { ruc: '20601234567', legalName: 'SOL DEL NORTE INMOBILIARIA S.A.C.' }
  state.rate = 3.75
  state.checkout = vi.fn(async () => ({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_1' }))
  state.open = vi.fn()
})

beforeEach(() => {
  cleanup()
  state.sw = true
  state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
  state.settled = true
  state.plan = 'paused'; state.used = 5; state.held = 0; state.teamOk = true
  state.legal = { ruc: '20601234567', legalName: 'SOL DEL NORTE INMOBILIARIA S.A.C.' }
  state.rate = 3.75
  state.checkout = vi.fn(async () => ({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_1' }))
  state.open = vi.fn()
})

describe('Renueva tu plan (H5)', () => {
  it('is a flow of one step: «Paso 1 de 1 · Revisar y pagar», closing to her Resumen', async () => {
    renderAt()
    await ready()
    expect(screen.getAllByText('Renovar Oqupa Negocio').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Paso 1 de 1 · Revisar y pagar').length).toBeGreaterThan(0)
    expect(screen.getByLabelText('Cerrar').getAttribute('href')).toBe('/app')
    expect(screen.getByText('Sol del Norte · tu plan terminó')).toBeTruthy()
  })

  it('starts at the 5 people who attend, says so, and prices them with IGV inside: Hoy pagas US$ 21.95', async () => {
    const { container } = renderAt()
    await ready()
    expect(screen.getByLabelText('Lugares').textContent).toBe('5')
    expect(screen.getByText('Tu equipo tiene 5 personas que atienden, así que el plan empieza con 5.')).toBeTruthy()
    expect(container.textContent).toContain('Negocio, 1 asesor')
    expect(container.textContent).toContain('4 asesores más x US$ 2.99')
    expect(container.textContent).toContain('US$ 11.96')
    expect(screen.getByText('US$ 21.95', { selector: 'span' })).toBeTruthy()
    expect(container.textContent).toContain('aprox. S/. 82.30 al mes')
    expect(container.textContent).toContain('IGV incluido · El RUC va en tu recibo')
    expect(container.textContent).toContain('Hoy pagas US$ 21.95 y luego el mismo día de cada mes.')
  })

  it('places never go below the people who attend (invitations that hold a place count too); more can be added', async () => {
    state.used = 3; state.held = 2
    renderAt()
    await ready()
    expect(screen.getByLabelText('Lugares').textContent).toBe('5')
    const less = screen.getByRole('button', { name: 'Quitar un lugar' })
    fireEvent.click(less)
    expect(screen.getByLabelText('Lugares').textContent).toBe('5')
    expect(less.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Agregar un lugar' }))
    expect(screen.getByLabelText('Lugares').textContent).toBe('6')
    fireEvent.click(less)
    expect(screen.getByLabelText('Lugares').textContent).toBe('5')
  })

  it('says what comes back, as she left it, and that la asistente is added later from Plan', async () => {
    renderAt()
    await ready()
    const box = screen.getByTestId('renew-back')
    expect(within(box).getByText('Vuelve como lo dejaste')).toBeTruthy()
    for (const t of ['La Analítica de toda la cuenta, con los últimos 12 meses.', 'Tus grupos, tu portada y Modo vitrina.', 'Las 5 Oportunidades al mes del equipo.', 'Sumar asesores a tu equipo.']) expect(within(box).getByText(t)).toBeTruthy()
    expect(screen.getByText('La asistente se agrega después, desde Plan.')).toBeTruthy()
  })

  it('CONTINUAR AL PAGO asks for the places on the screen (the wire carries them) and opens Stripe\'s page', async () => {
    renderAt()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Agregar un lugar' }))
    fireEvent.click(screen.getByRole('button', { name: /Continuar al pago/ }))
    await waitFor(() => expect(state.open).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1'))
    expect(state.checkout).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', seats: 6 })
  })

  it('a refusal shows the fixed Spanish line and the button comes back', async () => {
    state.checkout = vi.fn(async () => ({ ok: false, reason: 'seats_in_use', message: 'Algo salió mal. Vuelve a intentarlo.' }))
    renderAt()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Continuar al pago/ }))
    expect(await screen.findByText('Algo salió mal. Vuelve a intentarlo.')).toBeTruthy()
  })

  it('a company that never had Negocio still gets «Revisa tu plan», in two steps', async () => {
    state.plan = 'gratis'
    renderAt()
    expect(await screen.findByRole('heading', { name: 'Revisa tu plan' })).toBeTruthy()
    expect(screen.getAllByText('Paso 2 de 2 · Revisar y pagar').length).toBeGreaterThan(0)
  })
})
