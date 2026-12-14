// @vitest-environment jsdom
// ACC-05 — Equipo (concept w-team W-F21, w-invite W-F23, memberconfirm A-H6):
// the places line, INVITAR with ABRIR WHATSAPP / COPIAR ENLACE (Oqupa sends
// nothing), requests, open invitations, roles, default, Quitar with a pick.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Team } from '../../services/membershipService'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean | 'loading'> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'ada' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
const svc = vi.hoisted(() => ({
  mine: vi.fn(), team: vi.fn(), invite: vi.fn(), cancel: vi.fn(), decide: vi.fn(), role: vi.fn(), remove: vi.fn(), def: vi.fn(), keys: 0,
}))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readMine: (...a: unknown[]) => svc.mine(...a),
  readTeam: (...a: unknown[]) => svc.team(...a),
  invite: (...a: unknown[]) => svc.invite(...a),
  cancelInvite: (...a: unknown[]) => svc.cancel(...a),
  decide: (...a: unknown[]) => svc.decide(...a),
  changeRole: (...a: unknown[]) => svc.role(...a),
  removeMember: (...a: unknown[]) => svc.remove(...a),
  setDefault: (...a: unknown[]) => svc.def(...a),
  newIdempotencyKey: () => `key-000000000000000${++svc.keys}`,
}))

import EquipoInmobiliariaPage from '../EquipoInmobiliariaPage'

// jsdom has no <dialog>.showModal / close.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const ON = { commandGateway: true, inmobiliarias: true, membershipJoin: true }
const DEC21 = Date.parse('2026-12-21T17:00:00Z')
const team = (over: Partial<Team> = {}): Team => ({
  name: 'Sol del Norte',
  me: { uid: 'ada', titular: true },
  places: { plan: 'negocio', seats: 5, used: 2, held: 1, free: 2 },
  canInvite: true,
  canInviteNonAttendingAdmin: true,
  members: [
    { uid: 'ada', name: 'Ada Ruiz', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: true },
    { uid: 'bea', name: 'Bea Paz', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false },
  ],
  invitations: [{ inviteId: 'inv1', maskedPhone: '+51 900 *** 104', role: 'asesor', attends: true, expiresAt: DEC21, invitedBy: 'Ada Ruiz' }],
  requests: [{ uid: 'eva', name: 'Eva Soto', photoKey: null, requestedAt: DEC21 - 1, expiresAt: DEC21, laterBy: null }],
  ...over,
})

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/inmobiliaria/equipo']}>
    <Routes>
      <Route path="/app/inmobiliaria/equipo" element={<EquipoInmobiliariaPage />} />
      <Route path="/app/profile" element={<div>PERFIL</div>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  state.switches = { ...ON }
  for (const f of [svc.mine, svc.team, svc.invite, svc.cancel, svc.decide, svc.role, svc.remove, svc.def]) f.mockReset()
  svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin: true, attends: true, titular: true }, request: null } })
  svc.team.mockResolvedValue({ ok: true, team: team() })
})

describe('EquipoInmobiliariaPage', () => {
  it('switch off, or not an admin: back to the profile', async () => {
    state.switches = { ...ON, membershipJoin: false }
    renderPage()
    expect(screen.getByText('PERFIL')).toBeTruthy()
  })

  it('an asesor (not admin) is sent back', async () => {
    svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'X', admin: false, attends: true, titular: false }, request: null } })
    renderPage()
    await screen.findByText('PERFIL')
    expect(svc.team).not.toHaveBeenCalled()
  })

  it('the places line, people, invitations and requests', async () => {
    renderPage()
    await screen.findByText('Tu plan tiene 5 lugares: 2 en uso, 1 guardado para una invitación, 2 libres')
    expect(screen.getByText('Bea Paz')).toBeTruthy()
    expect(screen.getByText(/titular · administrador · atiende · atiende por defecto/i)).toBeTruthy()
    expect(screen.getByText('+51 900 *** 104')).toBeTruthy()
    expect(screen.getByText('Eva Soto')).toBeTruthy()
    expect(svc.team).toHaveBeenCalledWith('inmA')
  })

  it('INVITAR: makes the link; WhatsApp opens the admin\'s own app; nothing is sent by Oqupa', async () => {
    svc.invite.mockResolvedValue({
      ok: true,
      invite: {
        inviteId: 'inv2', link: 'https://oqupa-staging.web.app/invitacion/tok', whatsappUrl: 'https://wa.me/51900000105?text=Hola',
        maskedPhone: '+51 900 *** 105', expiresAt: DEC21, places: team().places,
      },
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^invitar$/i }))
    fireEvent.change(screen.getByLabelText(/celular/i), { target: { value: '900000105' } })
    fireEvent.click(screen.getByRole('button', { name: /crear invitación/i }))
    await screen.findByText('https://oqupa-staging.web.app/invitacion/tok')
    expect(svc.invite.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', { phone: '900000105', role: 'asesor', attends: true }])
    const wa = screen.getByRole('link', { name: /abrir whatsapp/i })
    expect(wa.getAttribute('href')).toBe('https://wa.me/51900000105?text=Hola')
    expect(screen.getByRole('button', { name: /copiar enlace/i })).toBeTruthy()
  })

  it('no free place: INVITAR still offers the non-attending admin, and SÍ is off with the reason', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ canInvite: false, places: { plan: 'negocio', seats: 3, used: 3, held: 0, free: 0 } }) })
    renderPage()
    const yes = await screen.findByRole('button', { name: /sí, es de mi equipo/i })
    expect(yes.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getAllByText(/no quedan lugares libres/i).length).toBeGreaterThan(0)
  })

  it('SÍ, ES DE MI EQUIPO answers once and reloads', async () => {
    svc.decide.mockResolvedValue({ ok: true })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /sí, es de mi equipo/i }))
    await waitFor(() => expect(svc.decide).toHaveBeenCalledTimes(1))
    expect(svc.decide.mock.calls[0]!.slice(0, 3)).toEqual(['inmA', 'eva', 'yes'])
    await waitFor(() => expect(svc.team).toHaveBeenCalledTimes(2))
  })

  it('a second admin\'s answer already given: the server message shows', async () => {
    svc.decide.mockResolvedValue({ ok: false, thrown: false, code: 'conflict', reason: 'already_decided', message: 'Carla ya respondió este pedido.', extra: {} })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /ahora no/i }))
    await screen.findByText('Carla ya respondió este pedido.')
  })

  it('cancels an open invitation', async () => {
    svc.cancel.mockResolvedValue({ ok: true })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /cancelar la invitación/i }))
    await waitFor(() => expect(svc.cancel.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', 'inv1']))
  })

  it('Quitar: hands her listings to the asesor picked', async () => {
    svc.team.mockResolvedValue({
      ok: true,
      team: team({
        members: [
          ...team().members,
          { uid: 'ciro', name: 'Ciro León', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false },
        ],
      }),
    })
    svc.remove.mockResolvedValue({ ok: true, moved: 3 })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar a Bea Paz' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /quitar del equipo/i }))
    fireEvent.click(within(dialog).getByRole('radio', { name: /ciro león/i }))
    fireEvent.click(within(dialog).getByRole('button', { name: /quitar del equipo/i }))
    await waitFor(() => expect(svc.remove).toHaveBeenCalledTimes(1))
    expect(svc.remove.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', { uid: 'bea', assignTo: 'ciro' }])
  })

  it('changes a role', async () => {
    svc.role.mockResolvedValue({ ok: true })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar a Bea Paz' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: /administrador que atiende/i }))
    fireEvent.click(within(dialog).getByRole('button', { name: /guardar rol/i }))
    await waitFor(() => expect(svc.role.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', { uid: 'bea', role: 'admin', attends: true }]))
  })

  it('a non-titular admin cannot change another admin', async () => {
    svc.team.mockResolvedValue({
      ok: true,
      team: team({
        me: { uid: 'ada', titular: false },
        members: [
          { uid: 'zoe', name: 'Zoe Titular', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: false },
          { uid: 'ada', name: 'Ada Ruiz', photoKey: null, role: 'admin', attends: true, titular: false, defaultAssignee: true },
          { uid: 'hugo', name: 'Hugo Admin', photoKey: null, role: 'admin', attends: false, titular: false, defaultAssignee: false },
        ],
      }),
    })
    renderPage()
    expect(screen.queryByRole('button', { name: 'Cambiar a Zoe Titular' })).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar a Hugo Admin' }))
    expect(screen.getByText(/solo el titular puede/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /quitar del equipo/i })).toBeNull()
  })
})
