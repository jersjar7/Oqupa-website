// @vitest-environment jsdom
// PRO-14 (F45) — /app for an independent asesor: his own Resumen instead of
// the old Mi panel, only while `webNegocioFree` is on. A member, a person, the
// switch off or a failed account read: exactly the page they had.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({
  switches: {} as Record<string, boolean | 'loading'>,
  account: { ctx: null as unknown, settled: true },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ...state.account }) }))
vi.mock('@/app/features/dashboard/pages/DashboardPage', () => ({ default: () => <div>MI PANEL</div> }))
vi.mock('@/app/features/listings/pages/ListingsPage', () => ({ default: () => <div>MIS PROPIEDADES</div> }))
vi.mock('@/app/features/negocio/pages/ResumenPage', () => ({ default: () => <div>RESUMEN INMOBILIARIA</div> }))
vi.mock('../pages/ResumenIndepPage', () => ({ default: () => <div>RESUMEN INDEPENDIENTE</div> }))

import { NegocioHome } from '@/app/features/negocio/NegocioRoutes'

const show = () => render(<MemoryRouter><NegocioHome /></MemoryRouter>)

beforeEach(() => {
  state.switches = { webNegocioFree: true, inmobiliarias: true }
  state.account = { ctx: { kind: 'independent' }, settled: true }
})
afterEach(cleanup)

describe('NegocioHome for an independent asesor', () => {
  it('switch on: his Resumen', async () => {
    show()
    expect(await screen.findByText('RESUMEN INDEPENDIENTE')).toBeTruthy()
  })
  it('switch off (production): Mi panel as before', () => {
    state.switches = { inmobiliarias: true }
    show()
    expect(screen.getByText('MI PANEL')).toBeTruthy()
  })
  it('a person who is not an asesor, or an unreadable account: Mi panel', () => {
    state.account = { ctx: { kind: 'person' }, settled: true }
    show()
    expect(screen.getByText('MI PANEL')).toBeTruthy()
    cleanup()
    state.account = { ctx: null, settled: true }
    show()
    expect(screen.getByText('MI PANEL')).toBeTruthy()
  })
  it('a member keeps the inmobiliaria pages', () => {
    state.switches = { webNegocioFree: true, commandGateway: true, inmobiliarias: true, accountContext: true, companyListings: true, teamNumbers: true }
    state.account = { ctx: { kind: 'member', inmId: 'i', inmName: 'Sol', logoKey: null, role: 'admin' }, settled: true }
    show()
    expect(screen.getByText('RESUMEN INMOBILIARIA')).toBeTruthy()
  })
  it('while the switch or the account is still being read: neither page yet', () => {
    state.switches = { webNegocioFree: 'loading' }
    show()
    expect(screen.queryByText('MI PANEL')).toBeNull()
    expect(screen.queryByText('RESUMEN INDEPENDIENTE')).toBeNull()
  })
})
