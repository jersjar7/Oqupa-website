// @vitest-environment jsdom
// NEG-20 — who gets Resumen and Propiedades: a member of an open inmobiliaria,
// only while the switches are on. Off (production) or anyone else: exactly the
// page they had. The side menu and the phone tabs follow.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { getMobileNavItems, getNavGroups } from '@/app/components/shell/navItems'
import type { Capabilities } from '@/app/components/shell/capabilities'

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
vi.mock('../pages/ResumenPage', () => ({ default: ({ inmName }: { inmName: string }) => <div>RESUMEN {inmName}</div> }))
vi.mock('../pages/PropiedadesPage', () => ({ default: ({ role }: { role: string }) => <div>PROPIEDADES {role}</div> }))

import { NegocioHome, NegocioListings } from '../NegocioRoutes'

const ON = { commandGateway: true, inmobiliarias: true, accountContext: true, companyListings: true, teamNumbers: true }
const admin = { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }

beforeEach(() => {
  state.switches = { ...ON }
  state.account = { ctx: admin, settled: true }
})
afterEach(cleanup)

const show = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>)

describe('NegocioHome / NegocioListings', () => {
  it('an admin: Resumen and Propiedades', () => {
    show(<><NegocioHome /><NegocioListings /></>)
    expect(screen.getByText('RESUMEN Sol del Norte')).toBeTruthy()
    expect(screen.getByText('PROPIEDADES admin')).toBeTruthy()
  })
  it('an asesor: Mi panel stays; Propiedades of her charge', () => {
    state.account = { ctx: { ...admin, role: 'asesor' }, settled: true }
    show(<><NegocioHome /><NegocioListings /></>)
    expect(screen.getByText('MI PANEL')).toBeTruthy()
    expect(screen.getByText('PROPIEDADES asesor')).toBeTruthy()
  })
  it('team numbers off: the admin keeps Mi panel, Propiedades stays', () => {
    state.switches = { ...ON, teamNumbers: false }
    show(<><NegocioHome /><NegocioListings /></>)
    expect(screen.getByText('MI PANEL')).toBeTruthy()
    expect(screen.getByText('PROPIEDADES admin')).toBeTruthy()
  })
  it.each(['commandGateway', 'inmobiliarias', 'accountContext', 'companyListings'])('%s off (production): the pages as before', (name) => {
    state.switches = { ...ON, [name]: false }
    show(<><NegocioHome /><NegocioListings /></>)
    expect(screen.getByText('MI PANEL')).toBeTruthy()
    expect(screen.getByText('MIS PROPIEDADES')).toBeTruthy()
  })
  it('not a member (a dueño, an independent asesor), or her membership unreadable: as before', () => {
    for (const ctx of [{ kind: 'person' }, { kind: 'independent' }, null]) {
      state.account = { ctx, settled: true }
      show(<><NegocioHome /><NegocioListings /></>)
      expect(screen.getByText('MI PANEL')).toBeTruthy()
      expect(screen.getByText('MIS PROPIEDADES')).toBeTruthy()
      cleanup()
    }
  })
  it('still reading: neither page flashes', () => {
    state.account = { ctx: null, settled: false }
    show(<NegocioHome />)
    expect(screen.queryByText('MI PANEL')).toBeNull()
    expect(screen.queryByText(/RESUMEN/)).toBeNull()
  })
})

describe('the side menu and the phone tabs', () => {
  const base: Capabilities = { isAdmin: false, isRealtor: true, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }
  const ids = (c: Capabilities) => getNavGroups(c).flatMap((g) => g.items.map((i) => `${i.id}:${i.label}:${i.to}`))
  it('an admin with her pages on: Resumen and Propiedades, where Mi panel and Mis propiedades were', () => {
    const caps = { ...base, isMember: true, negocioPages: { resumen: true } }
    expect(ids(caps).slice(0, 3)).toEqual(['resumen:Resumen:/app', 'oportunidades:Oportunidades:/app/leads', 'propiedades:Propiedades:/app/listings'])
    const tabs = getMobileNavItems(caps).map((i) => i.id)
    expect(tabs).toContain('resumen')
    expect(tabs).toContain('propiedades')
    expect(tabs).toHaveLength(5)
  })
  it('an asesor: Mi panel, and Propiedades', () => {
    const caps = { ...base, isMember: true, negocioPages: { resumen: false } }
    expect(ids(caps)).toContain('dashboard:Mi panel:/app')
    expect(ids(caps)).toContain('propiedades:Propiedades:/app/listings')
  })
  it('pages off: NEG-13 as it was (no Mis propiedades, no Propiedades)', () => {
    const caps = { ...base, isMember: true, negocioPages: null }
    expect(ids(caps).some((i) => i.startsWith('propiedades') || i.startsWith('misAnuncios'))).toBe(false)
  })
  it('never for someone who is not a member', () => {
    const caps = { ...base, negocioPages: { resumen: true } }
    expect(ids(caps)).toContain('misAnuncios:Mis propiedades:/app/listings')
    expect(ids(caps)).toContain('dashboard:Mi panel:/app')
  })
})
