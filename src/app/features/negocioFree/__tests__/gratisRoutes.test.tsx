// @vitest-environment jsdom
// PRO-15 — /app, /app/analitica and /app/grupos for a Gratis inmobiliaria's
// administradora: her Resumen and the locked Negocio pages. Anyone else, and
// everyone while the switch is off, keeps the page they had.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const st = vi.hoisted(() => ({
  gratis: { status: 'on', inmId: 'inm1', inmName: 'Tangarará' } as { status: string; inmId?: string; inmName?: string },
  negocio: { status: 'on', inmId: 'inm1', inmName: 'Tangarará', role: 'admin', resumen: true, teamNumbers: true, groups: true } as Record<string, unknown>,
}))
vi.mock('../useGratisInm', () => ({ useGratisInm: () => st.gratis }))
vi.mock('@/app/features/negocio/negocioSwitches', () => ({ useNegocioPages: () => st.negocio }))
vi.mock('../negocioFreeSwitch', () => ({ useIndepNegocio: () => 'off', useNegocioFreeSwitch: () => true }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: null, settled: true }) }))
vi.mock('@/app/features/inmobiliariaClose/closeSwitches', () => ({ useTitularNoticeOn: () => false, CLOSED_STATE_KEY: 'closed' }))
vi.mock('@/app/features/dashboard/pages/DashboardPage', () => ({ default: () => <div>MI PANEL</div> }))
vi.mock('@/app/features/listings/pages/ListingsPage', () => ({ default: () => <div>MIS PROPIEDADES</div> }))
vi.mock('@/app/features/negocio/pages/ResumenPage', () => ({ default: () => <div>RESUMEN INMOBILIARIA</div> }))
vi.mock('@/app/features/negocio/pages/GruposPage', () => ({ default: () => <div>GRUPOS REAL</div> }))
vi.mock('@/app/features/negocio/pages/GrupoPage', () => ({ default: () => <div>GRUPO REAL</div> }))
vi.mock('@/app/features/negocio/pages/PropiedadesPage', () => ({ default: () => <div>PROPIEDADES</div> }))
vi.mock('@/app/features/analytics/pages/AnalyticsPage', () => ({ default: () => <div>MI ANALITICA</div> }))
vi.mock('@/app/features/negocio/pages/AnaliticaNegocioPage', () => ({ default: () => <div>ANALITICA NEGOCIO</div> }))
vi.mock('../pages/ResumenGratisPage', () => ({ default: ({ inmName }: { inmName: string }) => <div>RESUMEN GRATIS {inmName}</div> }))
vi.mock('../pages/LockedNegocioPage', () => ({ default: ({ kind }: { kind: string }) => <div>BLOQUEADA {kind}</div> }))

import { NegocioAnalytics, NegocioGroups, NegocioHome } from '@/app/features/negocio/NegocioRoutes'

beforeEach(() => { st.gratis = { status: 'on', inmId: 'inm1', inmName: 'Tangarará' } })
afterEach(cleanup)
const at = (el: React.ReactElement, url = '/') => render(<MemoryRouter initialEntries={[url]}>{el}</MemoryRouter>)

describe('Gratis inmobiliaria routes', () => {
  it('/app is her Gratis Resumen', async () => {
    at(<NegocioHome />)
    expect(await screen.findByText('RESUMEN GRATIS Tangarará')).toBeTruthy()
  })
  it('/app/analitica and /app/grupos open the locked page', async () => {
    at(<NegocioAnalytics />)
    expect(await screen.findByText('BLOQUEADA analitica')).toBeTruthy()
    cleanup()
    at(<NegocioGroups />)
    expect(await screen.findByText('BLOQUEADA grupos')).toBeTruthy()
  })
  it('her own personal Analítica (?personal=1) stays reachable', async () => {
    at(<NegocioAnalytics />, '/?personal=1')
    expect(await screen.findByText('MI ANALITICA')).toBeTruthy()
  })
  it('not Gratis (Negocio, asesor, switch off): the pages they had', async () => {
    st.gratis = { status: 'off' }
    at(<NegocioHome />)
    expect(screen.getByText('RESUMEN INMOBILIARIA')).toBeTruthy()
    cleanup()
    at(<NegocioAnalytics />)
    expect(await screen.findByText('ANALITICA NEGOCIO')).toBeTruthy()
    cleanup()
    at(<NegocioGroups />)
    expect(screen.getByText('GRUPOS REAL')).toBeTruthy()
  })
  it('while her plan is being read: Resumen shows what it did, Analítica and Grupos wait (no flash of the real page)', () => {
    st.gratis = { status: 'checking' }
    at(<NegocioHome />)
    expect(screen.getByText('RESUMEN INMOBILIARIA')).toBeTruthy()
    cleanup()
    at(<NegocioAnalytics />)
    expect(screen.queryByText('ANALITICA NEGOCIO')).toBeNull()
    expect(screen.queryByText('BLOQUEADA analitica')).toBeNull()
    cleanup()
    at(<NegocioGroups />)
    expect(screen.queryByText('GRUPOS REAL')).toBeNull()
  })
})
