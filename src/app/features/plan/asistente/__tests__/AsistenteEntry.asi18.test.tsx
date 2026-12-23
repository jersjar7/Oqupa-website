// @vitest-environment jsdom
// ASI-18 (J42) — /app/asistente for an admin who is not an asesor: «Asistente sin activar» with the price (web only), or her
// team's page once someone has her; never when la asistente is not on sale.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const state = vi.hoisted(() => ({
  sw: {} as Record<string, boolean>, asesor: false, role: 'admin', plan: 'negocio', active: [] as string[], ending: [] as unknown[], rate: 3.75 as number | null,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { isVerifiedRealtor: state.asesor }, firebaseUser: { uid: 'u5' } }) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => state.sw[n] === true, useCapabilitySwitch: (n: string) => state.sw[n] === true }))
vi.mock('@/app/features/account/accountContext', () => ({
  useAccountContext: () => ({ ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: state.role }, settled: true }),
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => undefined }))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => (state.rate ? { usdToPen: state.rate, rateDate: '2026-12-22' } : null) }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: { plan: state.plan }, members: [] } })),
}))
vi.mock('@/app/features/negocioAsistente/holders', () => ({ readAsistenteHolders: vi.fn(async () => state.active) }))
vi.mock('@/app/features/negocioAsistente/allocations', () => ({ readEndingHolders: vi.fn(async () => state.ending) }))
vi.mock('@/app/features/asistenteMine/MiAsistentePage', () => ({ default: () => <p>MI ASISTENTE</p> }))

import AsistenteEntry from '../AsistenteSinActivarPage'

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderIt = () => render(<MemoryRouter initialEntries={['/app/asistente']}><Routes><Route path="/app/asistente" element={<AsistenteEntry />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>)

beforeEach(() => {
  cleanup()
  state.sw = { negocioBilling: true, asistenteBilling: true }
  state.asesor = false; state.role = 'admin'; state.plan = 'negocio'; state.active = []; state.ending = []; state.rate = 3.75
})

describe('Asistente sin activar (J42)', () => {
  it('draws the offer with one asesor\'s price and its soles, and no word about taxes', async () => {
    const { container } = renderIt()
    expect(await screen.findByRole('heading', { name: 'Una asistente para cada asesor' })).toBeTruthy()
    expect(screen.getByTestId('sin-activar-price').textContent).toBe('US$ 5.99 al mes por asesor · aprox. S/. 22.50')
    expect(container.textContent).not.toMatch(/IGV|impuesto/i)
    expect(screen.getByText('Ningún comprador se queda sin respuesta')).toBeTruthy()
  })
  it('AGREGAR LA ASISTENTE opens «¿Quién tendrá asistente?»', async () => {
    renderIt()
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar la asistente' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/negocio/asistente'))
  })
  it('shows the price without soles when there is no rate', async () => {
    state.rate = null
    renderIt()
    expect((await screen.findByTestId('sin-activar-price')).textContent).toBe('US$ 5.99 al mes por asesor')
  })
  it('goes to her team\'s page once someone has her, also while her end waits', async () => {
    state.active = ['u1']
    renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/asistente/equipo'))
    cleanup(); state.active = []; state.ending = [{ uid: 'u1', endsAt: 1 }]
    renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/asistente/equipo'))
  })
  it('is not for a plain asesor of the team, a company without Negocio, or while la asistente is not on sale', async () => {
    state.role = 'asesor'; renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
    cleanup(); state.role = 'admin'; state.plan = 'gratis'; renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
    cleanup(); state.plan = 'negocio'; state.sw = { negocioBilling: true, asistenteBilling: false }; renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
  it('an asesor still gets Mi asistente', async () => {
    state.asesor = true
    renderIt()
    expect(await screen.findByText('MI ASISTENTE')).toBeTruthy()
  })
})
