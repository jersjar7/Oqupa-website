// @vitest-environment jsdom
// NEG-28 — «Activar Negocio», the review step (concept F5 / F6 / L67 / L68, Web PDF pp. 319-320, 570).
// One price for everyone: the total with IGV inside (ADR-077), a company with a RUC and a person alike.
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
const ready = () => screen.findByRole('heading', { name: 'Revisa tu plan' })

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

describe('Activar Negocio — who gets here', () => {
  it('is Página no encontrada while negocioBilling is off', async () => {
    state.sw = false
    renderAt()
    expect(await screen.findByRole('heading', { name: 'Página no encontrada' })).toBeTruthy()
  })
  it('shows nothing while the switch is still loading', () => {
    state.sw = 'loading'
    const { container } = renderAt()
    expect(container.textContent).toBe('')
  })
  it('sends someone with no inmobiliaria to create one', async () => {
    state.ctx = { kind: 'person' }
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/inmobiliaria/crear'))
  })
  it('sends a member who is not an admin to her Resumen page', async () => {
    state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
  it('sends a company that already has Negocio to its Resumen', async () => {
    state.plan = 'negocio'
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
})

describe('Activar Negocio — the review (F5 / F6)', () => {
  it('draws the flow header, the title, the company and the step line', async () => {
    renderAt()
    await ready()
    expect(screen.getAllByText('Activar Oqupa Negocio').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Paso 2 de 2 · Revisar y pagar').length).toBeGreaterThan(0)
    expect(screen.getByLabelText('Cerrar').getAttribute('href')).toBe('/planes')
    expect(screen.getAllByText('Sol del Norte').length).toBeGreaterThan(0)
  })

  it('starts at the team already in it, and prices 5 asesores at US$ 21.95 with its soles line', async () => {
    const { container } = renderAt()
    await ready()
    expect(screen.getByLabelText('Asesores').textContent).toBe('5')
    expect(container.textContent).toContain('5 asesores · oportunidades y analítica')
    expect(screen.getByText('US$ 21.95')).toBeTruthy()
    expect(container.textContent).toContain('aprox. S/. 82.30 al mes')
  })

  it('a company with a RUC: the box is ticked with its verified RUC and name, and the line says the RUC goes on the receipt', async () => {
    const { container } = renderAt()
    await ready()
    const box = screen.getByRole('checkbox', { name: 'Compro para mi empresa' })
    expect(box.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('20601234567')).toBeTruthy()
    expect(screen.getByText('SOL DEL NORTE INMOBILIARIA S.A.C.')).toBeTruthy()
    expect(container.textContent).toContain('IGV incluido · El RUC va en tu recibo')
  })

  it('a person: the box is not ticked, the price is the same, and the line is only «IGV incluido»', async () => {
    state.legal = null
    const { container } = renderAt()
    await ready()
    expect(screen.getByRole('checkbox', { name: 'Compro para mi empresa' }).getAttribute('aria-checked')).toBe('false')
    expect(container.textContent).toContain('con RUC')
    expect(screen.getByText('US$ 21.95')).toBeTruthy()
    expect(container.textContent).toContain('IGV incluido')
    expect(container.textContent).not.toContain('El RUC va en tu recibo')
    expect(container.textContent).not.toMatch(/\bIGV\b.*(\+|se suma|más)/i)
  })

  it('the box only shows what is on file: it does not change by clicking', async () => {
    renderAt()
    await ready()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Compro para mi empresa' }))
    expect(screen.getByRole('checkbox', { name: 'Compro para mi empresa' }).getAttribute('aria-checked')).toBe('true')
  })

  it('the stepper changes the total; one asesor is US$ 9.99 and cannot go lower', async () => {
    const { container } = renderAt()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar un asesor' }))
    expect(screen.getByText('US$ 18.96')).toBeTruthy()
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Quitar un asesor' }))
    expect(screen.getByLabelText('Asesores').textContent).toBe('1')
    expect(screen.getByText('US$ 9.99')).toBeTruthy()
    expect(container.textContent).toContain('1 asesor · oportunidades y analítica')
    expect(screen.getByRole('button', { name: 'Quitar un asesor' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Agregar un asesor' }))
    expect(screen.getByText('US$ 12.98')).toBeTruthy()
  })

  it('with no stored rate there is no soles line (nothing invented)', async () => {
    state.rate = null
    const { container } = renderAt()
    await ready()
    expect(container.textContent).not.toContain('aprox.')
    expect(screen.getByText('US$ 21.95')).toBeTruthy()
  })

  it('says no promotion and no tax on top, and keeps the footer line with the Libro de Reclamaciones', async () => {
    const { container } = renderAt()
    await ready()
    expect(container.textContent).not.toMatch(/descuento|oferta|promoci|código|se suman/i)
    expect(container.textContent).toContain('Pago seguro con Stripe · Cancela cuando quieras')
    expect(screen.getByRole('link', { name: /Libro de Reclamaciones/ }).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })

  it('after coming back from Stripe without paying: a quiet line, nothing charged', async () => {
    renderAt('/negocio/activar?pago=cancelado')
    await ready()
    expect(screen.getByText('Volviste sin pagar. No te cobramos nada.')).toBeTruthy()
  })
  it('without that, the line is not there', async () => {
    renderAt()
    await ready()
    expect(screen.queryByText(/Volviste sin pagar/)).toBeNull()
  })
})

describe('Activar Negocio — Continuar al pago', () => {
  it('asks the server for the number on screen and opens the page Stripe returns, once', async () => {
    renderAt()
    await ready()
    const btn = screen.getByRole('button', { name: /Continuar al pago/i })
    fireEvent.click(btn)
    fireEvent.click(btn)
    await waitFor(() => expect(state.open).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1'))
    expect(state.checkout).toHaveBeenCalledTimes(1)
    expect(state.checkout).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', seats: 5 })
    expect(screen.getByText('Abriendo el pago seguro…')).toBeTruthy()
  })

  it('a refusal shows its Spanish line and gives the button back', async () => {
    state.checkout = vi.fn(async () => ({ ok: false, reason: 'already_subscribed', message: 'Esta inmobiliaria ya tiene Negocio.' }))
    renderAt()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Continuar al pago/i }))
    const toast = await screen.findByTestId('toast-region')
    await waitFor(() => expect(within(toast).getByText('Esta inmobiliaria ya tiene Negocio.')).toBeTruthy())
    expect(state.open).not.toHaveBeenCalled()
    expect(screen.queryByText('Abriendo el pago seguro…')).toBeNull()
    expect((screen.getByRole('button', { name: /Continuar al pago/i }) as HTMLButtonElement).disabled).toBe(false)
  })
})
