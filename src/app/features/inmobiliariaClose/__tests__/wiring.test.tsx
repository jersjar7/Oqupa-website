// @vitest-environment jsdom
// PLN-03 — where its screens sit: the no-titular notice above a member's home
// (/app), «Cerraste …» over /app/listings right after closing, and «Cerrar …»
// under «Tu lugar en …» for the titular. All off while their switches are.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({
  switches: {} as Record<string, boolean>,
  account: { ctx: null as unknown, settled: true },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ...state.account }) }))
vi.mock('@/app/features/dashboard/pages/DashboardPage', () => ({ default: () => <div>MI PANEL</div> }))
vi.mock('@/app/features/listings/pages/ListingsPage', () => ({ default: () => <div>MIS PROPIEDADES</div> }))
vi.mock('@/app/features/negocio/pages/ResumenPage', () => ({ default: () => <div>RESUMEN</div> }))
vi.mock('@/app/features/negocio/pages/PropiedadesPage', () => ({ default: () => <div>PROPIEDADES</div> }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'raul' }, user: { name: 'Raúl', isVerifiedRealtor: true } }),
}))
vi.mock('../closeService', async (orig) => ({
  ...(await orig<typeof import('../closeService')>()),
  readInmStatus: async () => 'sin_titular',
}))
vi.mock('@/app/features/titular/titularHandoverService', () => ({ previewHandover: async () => ({ status: 'refused', message: '' }) }))
import { NegocioHome, NegocioListings } from '@/app/features/negocio/NegocioRoutes'
import SalirInmobiliaria from '@/app/features/inmobiliaria/components/SalirInmobiliaria'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const asesora = { kind: 'member', inmId: 'inmS', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
const BASE = { commandGateway: true, inmobiliarias: true, accountContext: true, companyListings: true }

beforeEach(() => {
  state.switches = { ...BASE, titularExit: true, inmobiliariaClose: true }
  state.account = { ctx: asesora, settled: true }
})
afterEach(cleanup)

describe('PLN-03 wiring', () => {
  it('a member\'s home carries the no-titular notice', async () => {
    render(<MemoryRouter><NegocioHome /></MemoryRouter>)
    await screen.findByText('Sol del Norte no tiene titular')
    expect(screen.getByText('MI PANEL')).toBeTruthy()
  })

  it('titularExit off: the home as before', async () => {
    state.switches = { ...BASE, inmobiliariaClose: true }
    render(<MemoryRouter><NegocioHome /></MemoryRouter>)
    await new Promise((res) => setTimeout(res, 0))
    expect(screen.queryByText(/no tiene titular/)).toBeNull()
  })

  it('not a member: no notice', async () => {
    state.account = { ctx: { kind: 'independent' }, settled: true }
    render(<MemoryRouter><NegocioHome /></MemoryRouter>)
    await new Promise((res) => setTimeout(res, 0))
    expect(screen.queryByText(/no tiene titular/)).toBeNull()
  })

  it('/app/listings right after a close: «Cerraste …» over Mis propiedades', async () => {
    state.account = { ctx: { kind: 'independent' }, settled: true }
    const st = { pln03Closed: { inmId: 'inmT', name: 'Tangarará', returned: 6, reopenUntilWords: '16 de enero' } }
    render(<MemoryRouter initialEntries={[{ pathname: '/app/listings', state: st }]}><NegocioListings /></MemoryRouter>)
    expect(screen.getByText('MIS PROPIEDADES')).toBeTruthy()
    expect(await screen.findByText('Cerraste Tangarará')).toBeTruthy()
  })

  it('/app/listings any other time: no window', async () => {
    state.account = { ctx: { kind: 'independent' }, settled: true }
    render(<MemoryRouter initialEntries={['/app/listings']}><NegocioListings /></MemoryRouter>)
    await new Promise((res) => setTimeout(res, 0))
    expect(screen.queryByText(/Cerraste/)).toBeNull()
  })

  it('«Tu lugar en …»: the titular is offered Cerrar; off, only the line as before', () => {
    render(<MemoryRouter><SalirInmobiliaria inmId="inmT" inmName="Tangarará" titular admin /></MemoryRouter>)
    expect(screen.getByText('Eres el titular de Tangarará: no puedes salir mientras lo seas.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cerrar Tangarará' })).toBeTruthy()
    cleanup()
    state.switches = { ...BASE, titularExit: true }
    render(<MemoryRouter><SalirInmobiliaria inmId="inmT" inmName="Tangarará" titular admin /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: 'Cerrar Tangarará' })).toBeNull()
  })
})
