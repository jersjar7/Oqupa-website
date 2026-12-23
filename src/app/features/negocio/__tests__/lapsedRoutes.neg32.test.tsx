// @vitest-environment jsdom
// NEG-32 — /app and /app/analitica for an administradora whose plan ended: «Plan terminado» and «Analítica sin el plan».
// While the website does not sell Negocio (negocioBilling off), or while her plan is alive, the pages are the ones she always had.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const st = vi.hoisted(() => ({
  billing: true,
  plan: 'paused' as 'paused' | 'negocio' | null | undefined,
  negocio: { status: 'on', inmId: 'inm1', inmName: 'Tangarará', role: 'admin', resumen: true, teamNumbers: true, groups: true } as Record<string, unknown>,
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => st.billing, useCapabilitySwitchState: () => st.billing }))
vi.mock('../useNegocioPlan', () => ({ useNegocioPlanRead: (id: string | null) => (id ? st.plan : null) }))
vi.mock('../negocioSwitches', () => ({ useNegocioPages: () => st.negocio }))
vi.mock('@/app/features/negocioFree/useGratisInm', () => ({ useGratisInm: () => ({ status: 'off' }) }))
vi.mock('@/app/features/negocioFree/negocioFreeSwitch', () => ({ useIndepNegocio: () => 'off' }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: null, settled: true }) }))
vi.mock('@/app/features/inmobiliariaClose/closeSwitches', () => ({ useTitularNoticeOn: () => false, CLOSED_STATE_KEY: 'closed' }))
vi.mock('@/app/features/dashboard/pages/DashboardPage', () => ({ default: () => <div>MI PANEL</div> }))
vi.mock('@/app/features/listings/pages/ListingsPage', () => ({ default: () => <div>MIS PROPIEDADES</div> }))
vi.mock('../pages/ResumenPage', () => ({ default: () => <div>RESUMEN INMOBILIARIA</div> }))
vi.mock('../pages/PropiedadesPage', () => ({ default: () => <div>PROPIEDADES</div> }))
vi.mock('../pages/GruposPage', () => ({ default: () => <div>GRUPOS</div> }))
vi.mock('../pages/GrupoPage', () => ({ default: () => <div>GRUPO</div> }))
vi.mock('@/app/features/analytics/pages/AnalyticsPage', () => ({ default: () => <div>MI ANALITICA</div> }))
vi.mock('../pages/AnaliticaNegocioPage', () => ({ default: () => <div>ANALITICA NEGOCIO</div> }))
vi.mock('@/app/features/planLapse/ResumenLapsedPage', () => ({ default: () => <div>PLAN TERMINADO</div> }))
vi.mock('@/app/features/planLapse/AnaliticaLapsedPage', () => ({ default: () => <div>ANALITICA SIN EL PLAN</div> }))
vi.mock('@/app/features/planLapse/LapsedMemberBanner', () => ({ default: () => null }))

import { NegocioAnalytics, NegocioHome } from '../NegocioRoutes'

beforeEach(() => {
  st.billing = true
  st.plan = 'paused'
  st.negocio = { status: 'on', inmId: 'inm1', inmName: 'Tangarará', role: 'admin', resumen: true, teamNumbers: true, groups: true }
})
afterEach(cleanup)
const at = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>)

describe('a plan that ended', () => {
  it('/app is «Plan terminado» and /app/analitica is «Analítica sin el plan»', async () => {
    at(<NegocioHome />)
    expect(await screen.findByText('PLAN TERMINADO')).toBeTruthy()
    expect(screen.queryByText('RESUMEN INMOBILIARIA')).toBeNull()
    cleanup()
    at(<NegocioAnalytics />)
    expect(await screen.findByText('ANALITICA SIN EL PLAN')).toBeTruthy()
    expect(screen.queryByText('ANALITICA NEGOCIO')).toBeNull()
  })
  it('a live plan, or one that cannot be read, keeps the pages she had', async () => {
    for (const plan of ['negocio', null] as const) {
      st.plan = plan
      at(<NegocioHome />)
      expect(await screen.findByText('RESUMEN INMOBILIARIA')).toBeTruthy()
      cleanup()
      at(<NegocioAnalytics />)
      expect(await screen.findByText('ANALITICA NEGOCIO')).toBeTruthy()
      cleanup()
    }
  })
  it('while the plan is being read nothing of the real page flashes', () => {
    st.plan = undefined
    at(<NegocioHome />)
    expect(screen.queryByText('RESUMEN INMOBILIARIA')).toBeNull()
    expect(screen.queryByText('PLAN TERMINADO')).toBeNull()
  })
  it('negocioBilling off: the pages she had, and the plan is never asked', async () => {
    st.billing = false
    at(<NegocioHome />)
    expect(await screen.findByText('RESUMEN INMOBILIARIA')).toBeTruthy()
    cleanup()
    at(<NegocioAnalytics />)
    expect(await screen.findByText('ANALITICA NEGOCIO')).toBeTruthy()
  })
  it('an asesor never sees the administradora\'s lapsed Analítica', async () => {
    st.negocio = { ...st.negocio, role: 'asesor', resumen: false }
    at(<NegocioAnalytics />)
    expect(await screen.findByText('ANALITICA NEGOCIO')).toBeTruthy()
  })
})
