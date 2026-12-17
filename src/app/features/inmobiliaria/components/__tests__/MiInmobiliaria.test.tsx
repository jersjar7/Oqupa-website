// @vitest-environment jsdom
// ACC-05 — the profile's inmobiliaria row: member, waiting, or Crear.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
const svc = vi.hoisted(() => ({ mine: vi.fn() }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readMine: (...a: unknown[]) => svc.mine(...a),
}))
import MiInmobiliaria from '../MiInmobiliaria'

const ALL = { commandGateway: true, inmobiliarias: true, inmobiliariaCreate: true, membershipJoin: true }
const r = () => render(<MemoryRouter><MiInmobiliaria /></MemoryRouter>)
beforeEach(() => { state.switches = { ...ALL }; svc.mine.mockReset() })

describe('MiInmobiliaria', () => {
  it('an admin: where she works, opening Equipo', async () => {
    svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin: true, attends: true, titular: false }, request: null } })
    r()
    const link = await screen.findByRole('link', { name: /trabajas en sol del norte/i })
    expect(link.getAttribute('href')).toBe('/app/inmobiliaria/equipo')
  })
  it('an asesor: the line, no link', async () => {
    svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin: false, attends: true, titular: false }, request: null } })
    r()
    await screen.findByText('Trabajas en Sol del Norte')
    expect(screen.queryByRole('link')).toBeNull()
  })
  it('waiting: the request and its date', async () => {
    svc.mine.mockResolvedValue({ ok: true, mine: { member: null, request: { inmName: 'Sol del Norte', expiresAt: Date.parse('2026-12-21T17:00:00Z') } } })
    r()
    await screen.findByText('Falta que Sol del Norte confirme')
    expect(screen.getByText(/21 de diciembre/)).toBeTruthy()
  })
  it('neither, or membershipJoin off: Crear mi inmobiliaria', async () => {
    state.switches = { ...ALL, membershipJoin: false }
    r()
    expect(screen.getByRole('link', { name: /crear mi inmobiliaria/i })).toBeTruthy()
    expect(svc.mine).not.toHaveBeenCalled()
  })
  it('her business pages on (batch 4, L78): on a phone the row opens her inmobiliaria\'s list, admin or asesor', async () => {
    for (const admin of [true, false]) {
      svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin, attends: true, titular: false }, request: null } })
      const { unmount } = render(<MemoryRouter><MiInmobiliaria negocioMenu /></MemoryRouter>)
      const links = await screen.findAllByRole('link', { name: /trabajas en sol del norte/i })
      expect(links.map((l) => l.getAttribute('href'))).toContain('/app/negocio')
      unmount()
    }
  })
})
