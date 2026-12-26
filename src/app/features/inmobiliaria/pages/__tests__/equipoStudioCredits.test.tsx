// @vitest-environment jsdom
// w-ea-equipo: «Créditos del equipo» is really ON the Equipo page (2026-12-26: the card existed and was tested, but no page showed it,
// so an administrador could not let an asesor spend). Only while the studio's video is on, and only when there is an asesor.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ sw: {} as Record<string, boolean>, role: 'asesor' }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => h.sw[n] ?? false,
  useCapabilitySwitch: (n: string) => h.sw[n] === true,
}))
vi.mock('@/app/features/negocio/negocioSwitches', () => ({ useNegocioPages: () => ({ status: 'off' }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'ada' } }) }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({ listCompanyListings: async () => ({ ok: false }), loadRows: async () => [] }))
vi.mock('@/app/features/studioSettings/StudioTeamCredits', () => ({ default: (p: { inmId: string; myUid: string }) => <div data-testid="credits">{p.inmId} {p.myUid}</div> }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readMine: async () => ({ ok: true, mine: { member: { inmId: 'inmA', admin: true } } }),
  readTeam: async () => ({
    ok: true,
    team: {
      name: 'Sol del Norte', me: { uid: 'ada', titular: true }, places: { plan: 'negocio', seats: 5, used: 2, held: 0, free: 3 }, canInvite: true, canInviteNonAttendingAdmin: true,
      members: [
        { uid: 'ada', name: 'Ada Ruiz', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: true, since: 1 },
        { uid: 'bea', name: 'Bea Paz', photoKey: null, role: h.role, attends: true, titular: false, defaultAssignee: false, since: 1 },
      ],
      invitations: [], requests: [],
    },
  }),
}))

import EquipoInmobiliariaPage from '../EquipoInmobiliariaPage'

const show = () => render(<MemoryRouter><EquipoInmobiliariaPage /></MemoryRouter>)
const BASE = { commandGateway: true, inmobiliarias: true, membershipJoin: true }

describe('Equipo: who may spend the credits', () => {
  beforeEach(() => { cleanup(); h.role = 'asesor'; h.sw = { ...BASE, estudioIA: true, estudioAutoVideo: true } })

  it('shows the card to the administrador while the studio is on', async () => {
    show()
    expect((await screen.findByTestId('credits')).textContent).toBe('inmA ada')
  })
  it.each(['estudioIA', 'estudioAutoVideo'])('hides it with %s off', async (name) => {
    h.sw[name] = false
    show()
    await screen.findByText('Bea Paz')
    expect(screen.queryByTestId('credits')).toBeNull()
  })
  it('hides it when everyone is an administrador', async () => {
    h.role = 'admin'
    show()
    await screen.findByText('Bea Paz')
    expect(screen.queryByTestId('credits')).toBeNull()
  })
})
