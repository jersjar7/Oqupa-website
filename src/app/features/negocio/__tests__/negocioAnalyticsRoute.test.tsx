// @vitest-environment jsdom
// NEG-24 — who gets the inmobiliaria's Analítica at /app/analitica: a member,
// only while the company switches and team numbers are on. Off (production)
// or anyone else: the owner's Analítica exactly as before.
import { Suspense } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { getNavGroups } from '@/app/components/shell/navItems'

const state = vi.hoisted(() => ({
  switches: {} as Record<string, boolean | 'loading'>,
  account: { ctx: null as unknown, settled: true },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => null }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ...state.account }) }))
vi.mock('@/app/features/dashboard/pages/DashboardPage', () => ({ default: () => <div>MI PANEL</div> }))
vi.mock('@/app/features/listings/pages/ListingsPage', () => ({ default: () => <div>MIS PROPIEDADES</div> }))
vi.mock('@/app/features/analytics/pages/AnalyticsPage', () => ({ default: () => <div>ANALITICA DUEÑO</div> }))
vi.mock('../pages/AnaliticaNegocioPage', () => ({ default: ({ role, inmName }: { role: string; inmName: string }) => <div>ANALITICA {inmName} {role}</div> }))

import { NegocioAnalytics } from '../NegocioRoutes'

const ON = { commandGateway: true, inmobiliarias: true, accountContext: true, companyListings: true, teamNumbers: true }
const admin = { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }

beforeEach(() => {
  state.switches = { ...ON }
  state.account = { ctx: admin, settled: true }
})
afterEach(cleanup)

const show = (path = '/app/analitica') => render(
  <MemoryRouter initialEntries={[path]}><Suspense fallback={<div>CARGANDO</div>}><NegocioAnalytics /></Suspense></MemoryRouter>,
)

describe('NegocioAnalytics', () => {
  it('an admin: the inmobiliaria\'s Analítica', async () => {
    show()
    expect(await screen.findByText('ANALITICA Sol del Norte admin')).toBeTruthy()
  })
  it('an asesor: the same page, as an asesor (only her homes)', async () => {
    state.account = { ctx: { ...admin, role: 'asesor' }, settled: true }
    show()
    expect(await screen.findByText('ANALITICA Sol del Norte asesor')).toBeTruthy()
  })
  it.each(['teamNumbers', 'commandGateway', 'inmobiliarias', 'accountContext', 'companyListings'])('%s off (production): the owner page as before', async (name) => {
    state.switches = { ...ON, [name]: false }
    show()
    expect(await screen.findByText('ANALITICA DUEÑO')).toBeTruthy()
  })
  it('not a member: the owner page as before', async () => {
    state.account = { ctx: { kind: 'person' }, settled: true }
    show()
    expect(await screen.findByText('ANALITICA DUEÑO')).toBeTruthy()
  })
  it('?personal=1: a member\'s own page (her personal listings)', async () => {
    show('/app/analitica?personal=1')
    expect(await screen.findByText('ANALITICA DUEÑO')).toBeTruthy()
  })
  it('Analítica stays in a member\'s side menu', () => {
    const caps = { isAdmin: false, isRealtor: true, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false, isMember: true, negocioPages: { resumen: true } }
    expect(getNavGroups(caps).flatMap((g) => g.items.map((i) => i.to))).toContain('/app/analitica')
  })
})
