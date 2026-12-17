// @vitest-environment jsdom
// NEG-37 — who gets Grupos and a group's numbers: an inmobiliaria's admin,
// only while `listingGroups` (and Propiedades' switches) are on. Off, an
// asesor, or anyone else: the address goes to /app, as it did before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({
  switches: {} as Record<string, boolean | 'loading'>,
  account: { ctx: null as unknown, settled: true },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ...state.account }) }))
vi.mock('@/app/features/dashboard/pages/DashboardPage', () => ({ default: () => null }))
vi.mock('@/app/features/listings/pages/ListingsPage', () => ({ default: () => null }))
vi.mock('../pages/ResumenPage', () => ({ default: () => null }))
vi.mock('../pages/PropiedadesPage', () => ({ default: () => null }))
vi.mock('../pages/GruposPage', () => ({ default: ({ inmId }: { inmId: string }) => <div>GRUPOS {inmId}</div> }))
vi.mock('../pages/GrupoPage', () => ({ default: ({ groupId }: { groupId: string }) => <div>GRUPO {groupId}</div> }))

import { NegocioGroup, NegocioGroups } from '../NegocioRoutes'

const ON = { commandGateway: true, inmobiliarias: true, accountContext: true, companyListings: true, listingGroups: true }
const admin = { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }

beforeEach(() => {
  state.switches = { ...ON }
  state.account = { ctx: admin, settled: true }
})
afterEach(cleanup)

const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/app" element={<div>HOME</div>} />
      <Route path="/app/grupos" element={<NegocioGroups />} />
      <Route path="/app/grupos/:groupId" element={<NegocioGroup />} />
    </Routes>
  </MemoryRouter>,
)

describe('NegocioGroups / NegocioGroup', () => {
  it('an admin with groups on: Grupos and a group', () => {
    at('/app/grupos')
    expect(screen.getByText('GRUPOS inmA')).toBeTruthy()
    cleanup()
    at('/app/grupos/g1')
    expect(screen.getByText('GRUPO g1')).toBeTruthy()
  })
  it.each(['listingGroups', 'commandGateway', 'companyListings'])('%s off (production): /app, as before', (name) => {
    state.switches = { ...ON, [name]: false }
    at('/app/grupos')
    expect(screen.getByText('HOME')).toBeTruthy()
    cleanup()
    at('/app/grupos/g1')
    expect(screen.getByText('HOME')).toBeTruthy()
  })
  it('an asesor, or not a member: /app', () => {
    for (const ctx of [{ ...admin, role: 'asesor' }, { kind: 'person' }, null]) {
      state.account = { ctx, settled: true }
      at('/app/grupos')
      expect(screen.getByText('HOME')).toBeTruthy()
      cleanup()
    }
  })
  it('a malformed group address: /app', () => {
    at('/app/grupos/a%2Fb')
    expect(screen.getByText('HOME')).toBeTruthy()
  })
})
