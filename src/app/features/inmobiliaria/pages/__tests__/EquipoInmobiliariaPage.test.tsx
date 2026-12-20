// @vitest-environment jsdom
// ACC-05 + NEG-17 — Equipo (concept w-team, w-x-membermenu, w-invite,
// w-agentremove): the places line; the team table (role, «Atiende por
// defecto», propiedades, distritos, desde) with pending invitations (masked
// number, when made, expiry, COPIAR ENLACE, cancel); requests with SÍ only
// when a place is free; INVITAR that holds the place before WhatsApp opens;
// the row menu (titular protections); Quitar with who attends now.
//
// Changed from ACC-05 (NEG-17 gate, spec 03 §2.2): with no free place SÍ is
// absent — it used to stay. A requester who also holds an invitation still
// joins through the invitation, whose place is already held.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { Team } from '../../services/membershipService'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean | 'loading'>, negocio: { status: 'off' } as Record<string, unknown> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/app/features/negocio/negocioSwitches', () => ({ useNegocioPages: () => state.negocio }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'ada' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
const neg = vi.hoisted(() => ({ list: vi.fn(), rows: vi.fn() }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({
  listCompanyListings: (...a: unknown[]) => neg.list(...a),
  loadRows: (...a: unknown[]) => neg.rows(...a),
}))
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
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.now()
const EXP = NOW + 6 * DAY // made one day ago
const member = (o: Partial<Team['members'][number]> & { uid: string; name: string }): Team['members'][number] => ({
  photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false, since: Date.parse('2024-03-01T12:00:00Z'), ...o,
})
const team = (over: Partial<Team> = {}): Team => ({
  name: 'Sol del Norte',
  me: { uid: 'ada', titular: true },
  places: { plan: 'negocio', seats: 5, used: 2, held: 1, free: 2 },
  canInvite: true,
  canInviteNonAttendingAdmin: true,
  members: [
    member({ uid: 'ada', name: 'Ada Ruiz', role: 'admin', titular: true, defaultAssignee: true, since: Date.parse('2014-05-01T12:00:00Z') }),
    member({ uid: 'bea', name: 'Bea Paz' }),
  ],
  invitations: [{ inviteId: 'inv1', maskedPhone: '+51 900 *** 104', role: 'asesor', attends: true, expiresAt: EXP, invitedBy: 'Ada Ruiz' }],
  requests: [{ uid: 'eva', name: 'Eva Soto', photoKey: null, requestedAt: NOW - 60 * 60 * 1000, expiresAt: EXP, laterBy: null }],
  ...over,
})

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname}{l.search}</div>
}

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/inmobiliaria/equipo']}>
    <Routes>
      <Route path="/app/inmobiliaria/equipo" element={<EquipoInmobiliariaPage />} />
      <Route path="/app/profile" element={<div>PERFIL</div>} />
      <Route path="/app/listings" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

const openMenu = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }))
  return screen.getByRole('menu')
}

beforeEach(() => {
  state.switches = { ...ON }
  state.negocio = { status: 'off' }
  window.localStorage.clear()
  for (const f of [svc.mine, svc.team, svc.invite, svc.cancel, svc.decide, svc.role, svc.remove, svc.def, neg.list, neg.rows]) f.mockReset()
  svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin: true, attends: true, titular: true }, request: null } })
  svc.team.mockResolvedValue({ ok: true, team: team() })
  neg.list.mockResolvedValue({ ok: true, listings: [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }], truncated: false })
  neg.rows.mockResolvedValue([
    { asesorUid: 'bea', district: 'Castilla' },
    { asesorUid: 'bea', district: 'Piura' },
    { asesorUid: 'bea', district: 'Piura' },
    { asesorUid: null, district: 'Piura' },
  ])
})

describe('EquipoInmobiliariaPage — access', () => {
  it('switch off: back to the profile', async () => {
    state.switches = { ...ON, membershipJoin: false }
    renderPage()
    expect(screen.getByText('PERFIL')).toBeTruthy()
  })

  it('an asesor (not admin) is sent back, and the team is never read', async () => {
    svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'X', admin: false, attends: true, titular: false }, request: null } })
    renderPage()
    await screen.findByText('PERFIL')
    expect(svc.team).not.toHaveBeenCalled()
  })
})

describe('EquipoInmobiliariaPage — the table', () => {
  it('places line, roles, «Atiende por defecto», propiedades, distritos, desde', async () => {
    renderPage()
    await screen.findByText('Tu plan tiene 5 lugares: 2 en uso, 1 guardado para una invitación, 2 libres')
    expect(svc.team).toHaveBeenCalledWith('inmA')
    const table = screen.getByRole('table', { name: 'Equipo' })
    const ada = within(table).getByRole('row', { name: /Ada Ruiz/ })
    // The role shows twice: in its column (lg) and under the name (narrower).
    expect(within(ada).getAllByText('Administrador · atiende')).toHaveLength(2)
    expect(within(ada).getByText('Titular · Atiende por defecto')).toBeTruthy()
    expect(within(ada).getByText('2014')).toBeTruthy()
    const bea = within(table).getByRole('row', { name: /Bea Paz/ })
    expect(within(bea).getAllByText('Asesor')).toHaveLength(2)
    await waitFor(() => expect(within(bea).getByText('3')).toBeTruthy())
    expect(within(bea).getByText('Piura, Castilla')).toBeTruthy()
    expect(within(ada).getByText('0')).toBeTruthy()
  })

  it('an admin who does not attend reads «Administrador · no atiende»', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ members: [...team().members, member({ uid: 'hugo', name: 'Hugo Sol', role: 'admin', attends: false })] }) })
    renderPage()
    expect(await screen.findAllByText('Administrador · no atiende')).toHaveLength(2)
  })

  it('company listings refused: the two columns say «—», the rest still shows', async () => {
    neg.list.mockResolvedValue({ ok: false, thrown: false, code: 'not_available', reason: null, message: 'x', extra: {} })
    renderPage()
    const row = await screen.findByRole('row', { name: /Bea Paz/ })
    await waitFor(() => expect(within(row).getAllByText('—').length).toBe(2))
  })

  it('a pending invitation: masked number, «Enviada hace 1 día · vence en 6 días»; no copy link on another browser', async () => {
    renderPage()
    expect(await screen.findByText('+51 900 *** 104')).toBeTruthy()
    expect(screen.getAllByText('Pendiente').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/^Enviada hace 1 día · vence en [56] días/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /copiar el enlace de la invitación/i })).toBeNull()
  })

  it('the invitation ⋯ without a kept link: only «Cancelar invitación», with its line (A-I113)', async () => {
    renderPage()
    const menu = await openMenu('Opciones de la invitación a +51 900 *** 104')
    expect(within(menu).queryByRole('menuitem', { name: /copiar enlace/i })).toBeNull()
    const cancel = within(menu).getByRole('menuitem', { name: /cancelar invitación/i })
    expect(cancel.textContent).toContain('Libera el lugar al instante')
  })

  it('the invitation ⋯ with the link kept on this browser: «Copiar enlace» + «Para mandárselo tú por WhatsApp»; it copies', async () => {
    window.localStorage.setItem('oqupa.inviteLinks.ada', JSON.stringify({ inv1: { link: 'https://oqupa.com/invitacion/abc123', exp: EXP } }))
    const write = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    renderPage()
    const menu = await openMenu('Opciones de la invitación a +51 900 *** 104')
    const copy = within(menu).getByRole('menuitem', { name: /copiar enlace/i })
    expect(copy.textContent).toContain('Para mandárselo tú por WhatsApp')
    fireEvent.click(copy)
    await waitFor(() => expect(write).toHaveBeenCalledWith('https://oqupa.com/invitacion/abc123'))
    await screen.findByText('Enlace copiado')
  })

  it('cancelling the invitation says «Invitación cancelada»', async () => {
    svc.cancel.mockResolvedValue({ ok: true })
    renderPage()
    const menu = await openMenu('Opciones de la invitación a +51 900 *** 104')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /cancelar invitación/i }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancelar invitación$/i }))
    await screen.findByText('Invitación cancelada')
  })
})

describe('EquipoInmobiliariaPage — an administrador who also attends (A-I114)', () => {
  const withAdmins = () => svc.team.mockResolvedValue({
    ok: true,
    team: team({
      members: [
        member({ uid: 'ada', name: 'Ada Ruiz', role: 'admin', titular: true, defaultAssignee: true }),
        member({ uid: 'hugo', name: 'Hugo Admin', role: 'admin', attends: true }),
        member({ uid: 'luz', name: 'Luz Admin', role: 'admin', attends: false }),
        member({ uid: 'bea', name: 'Bea Paz' }),
      ],
    }),
  })
  it('the menu of an administrador has the switch with its line; «Atiende por defecto» only while it is on', async () => {
    withAdmins()
    renderPage()
    const on = await openMenu('Opciones de Hugo Admin')
    const sw = within(on).getByRole('menuitem', { name: /también atiende compradores/i })
    expect(sw.textContent).toContain('Recibe los mensajes de WhatsApp de las casas que le asignes.')
    expect(within(on).getByRole('menuitem', { name: /atiende por defecto/i })).toBeTruthy()
    fireEvent.keyDown(on, { key: 'Escape' })
    const off = await openMenu('Opciones de Luz Admin')
    expect(within(off).getByRole('menuitem', { name: /también atiende compradores/i })).toBeTruthy()
    expect(within(off).queryByRole('menuitem', { name: /atiende por defecto/i })).toBeNull()
  })
  it('an asesor\'s menu has no such switch', async () => {
    withAdmins()
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    expect(within(menu).queryByRole('menuitem', { name: /también atiende compradores/i })).toBeNull()
  })
  it('turning it off saves at once and says «ya no atiende compradores»', async () => {
    withAdmins()
    svc.role.mockResolvedValue({ ok: true })
    renderPage()
    const menu = await openMenu('Opciones de Hugo Admin')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /también atiende compradores/i }))
    await waitFor(() => expect(svc.role.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', { uid: 'hugo', role: 'admin', attends: false }]))
    await screen.findByText('Hugo ya no atiende compradores')
  })
  it('turning it on says «atiende compradores»; a refusal shows the server\'s words', async () => {
    withAdmins()
    svc.role.mockResolvedValueOnce({ ok: false, thrown: false, code: 'invalid', reason: 'no_place', message: 'No quedan lugares libres en tu plan.', extra: {} })
    renderPage()
    const menu = await openMenu('Opciones de Luz Admin')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /también atiende compradores/i }))
    await screen.findByText('No quedan lugares libres en tu plan.')
    expect(svc.role.mock.calls[0]![1]).toEqual({ uid: 'luz', role: 'admin', attends: true })
  })
})

describe('EquipoInmobiliariaPage — requests', () => {
  it('a free place, not the last: SÍ shows and no place line, no price', async () => {
    renderPage()
    expect(await screen.findByText('Eva Soto pide unirse')).toBeTruthy()
    expect(screen.getByRole('button', { name: /sí, es de mi equipo/i })).toBeTruthy()
    expect(screen.queryByText(/lugar libre/)).toBeNull()
    expect(screen.queryByText(/S\/|US\$/)).toBeNull()
  })

  it('the last free place: says so with the count', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ places: { plan: 'negocio', seats: 7, used: 5, held: 1, free: 1 } }) })
    renderPage()
    expect(await screen.findByText('Usará el último lugar libre de tu plan (7 lugares: 5 en uso, 1 guardado para una invitación).')).toBeTruthy()
    expect(screen.getByRole('button', { name: /sí, es de mi equipo/i })).toBeTruthy()
  })

  it('no free place: SÍ is absent; «Agrega un lugar en Plan»; AHORA NO and NO ES DE AQUÍ stay', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ canInvite: false, places: { plan: 'negocio', seats: 3, used: 3, held: 0, free: 0 } }) })
    renderPage()
    expect(await screen.findByText('Tu plan no tiene un lugar libre para Eva.')).toBeTruthy()
    expect(screen.getByText('Agrega un lugar en Plan.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /sí, es de mi equipo/i })).toBeNull()
    expect(screen.getByRole('button', { name: /ahora no/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /no es de aquí/i })).toBeTruthy()
  })

  it('Gratis: needs Negocio; SÍ absent', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ canInvite: false, places: { plan: 'gratis', seats: 1, used: 1, held: 0, free: 0 } }) })
    renderPage()
    expect((await screen.findAllByText('Para sumar asesores, Sol del Norte necesita Negocio.')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /sí, es de mi equipo/i })).toBeNull()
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

  it('who said «ahora no» shows on the card', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ requests: [{ ...team().requests[0]!, laterBy: 'Carla Zapata' }] }) })
    renderPage()
    expect(await screen.findByText(/Carla dijo «ahora no»/)).toBeTruthy()
  })
})

describe('EquipoInmobiliariaPage — INVITAR', () => {
  const made = {
    inviteId: 'inv2', link: 'https://oqupa-staging.web.app/invitacion/tok', whatsappUrl: 'https://wa.me/51900000105?text=Hola',
    maskedPhone: '+51 900 *** 105', expiresAt: EXP + DAY, places: team().places,
  }

  it('ABRIR WHATSAPP: the window opens on the click, goes to WhatsApp only after the invitation (and its place) exist', async () => {
    let resolve: (v: unknown) => void = () => {}
    svc.invite.mockReturnValue(new Promise((r) => { resolve = r }))
    const win = { opener: {} as unknown, location: { href: '' }, close: vi.fn() }
    const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^invitar$/i }))
    fireEvent.change(screen.getByLabelText(/celular/i), { target: { value: '900000105' } })
    fireEvent.click(screen.getByRole('button', { name: /abrir whatsapp/i }))
    expect(open).toHaveBeenCalledTimes(1)
    expect(win.location.href).toBe('')
    expect(svc.invite.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', { phone: '900000105', role: 'asesor', attends: true }])
    resolve({ ok: true, invite: made })
    await waitFor(() => expect(win.location.href).toBe('https://wa.me/51900000105?text=Hola'))
    expect(win.opener).toBeNull()
    await screen.findByText('https://oqupa-staging.web.app/invitacion/tok')
    open.mockRestore()
  })

  it('refused (no place): the window closes, the reason shows, nothing opens', async () => {
    svc.invite.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: 'no_place', message: 'Tu plan no tiene un lugar libre. Quita a alguien o cancela una invitación.', extra: {} })
    const win = { opener: {}, location: { href: '' }, close: vi.fn() }
    const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^invitar$/i }))
    fireEvent.change(screen.getByLabelText(/celular/i), { target: { value: '900000105' } })
    fireEvent.click(screen.getByRole('button', { name: /abrir whatsapp/i }))
    await screen.findByText('Tu plan no tiene un lugar libre. Quita a alguien o cancela una invitación.')
    expect(win.close).toHaveBeenCalled()
    expect(win.location.href).toBe('')
    open.mockRestore()
  })

  it('the link made here can be copied later from the pending row', async () => {
    svc.invite.mockResolvedValue({ ok: true, invite: made })
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^invitar$/i }))
    fireEvent.change(screen.getByLabelText(/celular/i), { target: { value: '900000105' } })
    fireEvent.click(screen.getByRole('button', { name: /abrir whatsapp/i }))
    await screen.findByText('https://oqupa-staging.web.app/invitacion/tok')
    svc.team.mockResolvedValue({ ok: true, team: team({ invitations: [...team().invitations, { inviteId: 'inv2', maskedPhone: '+51 900 *** 105', role: 'asesor', attends: true, expiresAt: EXP + DAY, invitedBy: 'Ada Ruiz' }] }) })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cerrar/i }))
    // A-I113: the copy lives in the invitation's ⋯ menu.
    const menu = await openMenu('Opciones de la invitación a +51 900 *** 105')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /copiar enlace/i }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://oqupa-staging.web.app/invitacion/tok'))
    // The other invitation was made elsewhere: no link to copy.
    fireEvent.keyDown(menu, { key: 'Escape' })
    const other = await openMenu('Opciones de la invitación a +51 900 *** 104')
    expect(within(other).queryByRole('menuitem', { name: /copiar enlace/i })).toBeNull()
    open.mockRestore()
  })

  it('the last free place with someone waiting: the warning', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ places: { plan: 'negocio', seats: 7, used: 5, held: 1, free: 1 } }) })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^invitar$/i }))
    expect(screen.getByText('Eva Soto pide unirse y espera el último lugar libre. Si invitas, ese lugar será para esta invitación.')).toBeTruthy()
  })

  it('an admin who does not attend: no place held, no warning', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ places: { plan: 'negocio', seats: 7, used: 5, held: 1, free: 1 } }) })
    svc.invite.mockResolvedValue({ ok: true, invite: made })
    vi.spyOn(window, 'open').mockReturnValue(null)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^invitar$/i }))
    fireEvent.click(screen.getByRole('radio', { name: /administrador/i }))
    expect(screen.queryByText(/espera el último lugar libre/)).toBeNull()
    fireEvent.change(screen.getByLabelText(/celular/i), { target: { value: '900000105' } })
    fireEvent.click(screen.getByRole('button', { name: /abrir whatsapp/i }))
    await waitFor(() => expect(svc.invite.mock.calls[0]![1]).toEqual({ phone: '900000105', role: 'admin', attends: false }))
  })
})

describe('EquipoInmobiliariaPage — row menu, cancel, Quitar', () => {
  it('cancels an open invitation after asking; its kept link is forgotten', async () => {
    window.localStorage.setItem('oqupa.inviteLinks.ada', JSON.stringify({ inv1: { link: 'https://oqupa.com/invitacion/abc', exp: EXP } }))
    svc.cancel.mockResolvedValue({ ok: true })
    renderPage()
    const menu = await openMenu('Opciones de la invitación a +51 900 *** 104')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /cancelar invitación/i }))
    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar invitación/i }))
    await waitFor(() => expect(svc.cancel.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', 'inv1']))
    await waitFor(() => expect(window.localStorage.getItem('oqupa.inviteLinks.ada')).toBeNull())
  })

  it('Quitar: says what stays and that her place frees; hands her listings to the asesor picked', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ members: [...team().members, member({ uid: 'ciro', name: 'Ciro León' })] }) })
    svc.remove.mockResolvedValue({ ok: true, moved: 3 })
    renderPage()
    await screen.findByText('Piura, Castilla')
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /quitar del equipo/i }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('Quitar a Bea del equipo')).toBeTruthy()
    expect(within(dialog).getByText('Sus 3 publicaciones (incluidas las que trajo) y sus próximas visitas se quedan con Sol del Norte.')).toBeTruthy()
    expect(within(dialog).getByText('Su lugar del plan queda libre.')).toBeTruthy()
    expect(within(dialog).getByText('Los dueños de las propiedades que lo eligieron deciden si siguen con él.')).toBeTruthy()
    // Starts on the default asesor.
    expect(within(dialog).getByRole('radio', { name: /ada ruiz/i }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(within(dialog).getByRole('radio', { name: /ciro león/i }))
    expect(within(dialog).getByText('Los mensajes nuevos irán a Ciro, que confirma sus visitas.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: /^quitar$/i }))
    await waitFor(() => expect(svc.remove).toHaveBeenCalledTimes(1))
    expect(svc.remove.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', { uid: 'bea', assignTo: 'ciro' }])
  })

  it('Quitar refused: stays open with the reason, nothing else changes', async () => {
    svc.remove.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: 'not_member', message: 'Esta persona ya no está en el equipo.', extra: {} })
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /quitar del equipo/i }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /^quitar$/i }))
    await screen.findByText('Esta persona ya no está en el equipo.')
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })

  it('Rol: hacer administrador', async () => {
    svc.role.mockResolvedValue({ ok: true })
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Rol: hacer administrador' }))
    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /guardar/i }))
    await waitFor(() => expect(svc.role.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', { uid: 'bea', role: 'admin', attends: true }]))
  })

  it('Atiende por defecto: sets her', async () => {
    svc.def.mockResolvedValue({ ok: true })
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /atiende por defecto/i }))
    await waitFor(() => expect(svc.def.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', 'bea']))
  })

  it('the titular and yourself: no Rol, no Quitar', async () => {
    renderPage()
    const menu = await openMenu('Opciones de Ada Ruiz')
    expect(within(menu).queryByRole('menuitem', { name: /quitar/i })).toBeNull()
    expect(within(menu).queryByRole('menuitem', { name: /rol/i })).toBeNull()
  })

  it('a non-titular admin cannot change or remove another admin', async () => {
    svc.team.mockResolvedValue({
      ok: true,
      team: team({
        me: { uid: 'ada', titular: false },
        members: [
          member({ uid: 'zoe', name: 'Zoe Titular', role: 'admin', titular: true }),
          member({ uid: 'ada', name: 'Ada Ruiz', role: 'admin', defaultAssignee: true }),
          member({ uid: 'hugo', name: 'Hugo Admin', role: 'admin', attends: false }),
          member({ uid: 'bea', name: 'Bea Paz' }),
        ],
      }),
    })
    renderPage()
    expect(await screen.findByText('Hugo Admin')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Opciones de Hugo Admin' })).toBeNull()
    const zoe = await openMenu('Opciones de Zoe Titular')
    expect(within(zoe).queryByRole('menuitem', { name: /quitar|rol/i })).toBeNull()
    fireEvent.keyDown(zoe, { key: 'Escape' })
    const bea = await openMenu('Opciones de Bea Paz')
    expect(within(bea).getByRole('menuitem', { name: /quitar del equipo/i })).toBeTruthy()
  })

  it('Sus propiedades: absent while Propiedades is off', async () => {
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    expect(within(menu).queryByRole('menuitem', { name: /sus propiedades/i })).toBeNull()
  })

  it('Sus propiedades: opens Propiedades filtered to her', async () => {
    state.negocio = { status: 'on', inmId: 'inmA', inmName: 'Sol del Norte', role: 'admin', resumen: false }
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /sus propiedades/i }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/listings?asesor=bea')
  })

})

describe('EquipoInmobiliariaPage — hostile review round 1', () => {
  it('clicking a row opens her role as it is: nothing changes on GUARDAR', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('row', { name: /Bea Paz/ }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByRole('radio', { name: /^asesor/i }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(within(dialog).getByRole('button', { name: /guardar/i }))
    expect(svc.role).not.toHaveBeenCalled()
  })

  it('Quitar with no listings counted: the picker still shows, and the default moves with the pick', async () => {
    neg.rows.mockResolvedValue([])
    svc.team.mockResolvedValue({ ok: true, team: team({ members: [
      member({ uid: 'ada', name: 'Ada Ruiz', role: 'admin', titular: true }),
      member({ uid: 'bea', name: 'Bea Paz', defaultAssignee: true }),
      member({ uid: 'ciro', name: 'Ciro León' }),
    ] }) })
    renderPage()
    await screen.findByText('Bea Paz')
    await waitFor(() => expect(neg.rows).toHaveBeenCalled())
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /quitar del equipo/i }))
    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: /ciro león/i }))
    expect(within(dialog).getByText(/Ciro también pasa a atender por defecto/)).toBeTruthy()
  })

  it('a cut listing list: counts unknown («—»), never small', async () => {
    neg.list.mockResolvedValue({ ok: true, listings: [{ id: 'l1' }], truncated: true })
    renderPage()
    const row = await screen.findByRole('row', { name: /Bea Paz/ })
    await waitFor(() => expect(within(row).getAllByText('—').length).toBe(2))
  })

  it('Quitar after a lost answer: the pick is locked, the retry is the same command; closing reloads', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team({ members: [...team().members, member({ uid: 'ciro', name: 'Ciro León' })] }) })
    svc.remove.mockResolvedValue({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /quitar del equipo/i }))
    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: /ciro león/i }))
    fireEvent.click(within(dialog).getByRole('button', { name: /^quitar$/i }))
    await within(dialog).findByText('No pudimos completar esto. Vuelve a intentarlo.')
    expect(within(dialog).queryByRole('radio')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: /^quitar$/i }))
    await waitFor(() => expect(svc.remove).toHaveBeenCalledTimes(2))
    expect(svc.remove.mock.calls[1]!.slice(1)).toEqual(svc.remove.mock.calls[0]!.slice(1))
    const before = svc.team.mock.calls.length
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar/i }))
    await waitFor(() => expect(svc.team.mock.calls.length).toBeGreaterThan(before))
  })

  it('INVITAR after a lost answer: number and role locked, the retry is the same command', async () => {
    svc.invite.mockResolvedValue({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    vi.spyOn(window, 'open').mockReturnValue(null)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^invitar$/i }))
    fireEvent.change(screen.getByLabelText(/celular/i), { target: { value: '900000105' } })
    fireEvent.click(screen.getByRole('button', { name: /abrir whatsapp/i }))
    await screen.findByText('No pudimos completar esto. Vuelve a intentarlo.')
    expect(screen.queryByLabelText(/celular/i)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /abrir whatsapp/i }))
    await waitFor(() => expect(svc.invite).toHaveBeenCalledTimes(2))
    expect(svc.invite.mock.calls[1]).toEqual(svc.invite.mock.calls[0])
  })

})

describe('EquipoInmobiliariaPage — hostile review round 2', () => {
  it('Quitar refused: closing re-reads the team (it may have changed meanwhile)', async () => {
    svc.remove.mockResolvedValue({ ok: false, thrown: false, code: 'not_seated', reason: null, message: 'Esta persona ya no está en el equipo.', extra: {} })
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /quitar del equipo/i }))
    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /^quitar$/i }))
    await within(dialog).findByText('Esta persona ya no está en el equipo.')
    const before = svc.team.mock.calls.length
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar/i }))
    await waitFor(() => expect(svc.team.mock.calls.length).toBeGreaterThan(before))
  })

  it('Rol after a lost answer, then Cancelar: no «cambiado» toast, the team is read again', async () => {
    svc.role.mockResolvedValue({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    renderPage()
    const menu = await openMenu('Opciones de Bea Paz')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /rol/i }))
    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /guardar/i }))
    await within(dialog).findByText('No pudimos completar esto. Vuelve a intentarlo.')
    const before = svc.team.mock.calls.length
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar/i }))
    await waitFor(() => expect(svc.team.mock.calls.length).toBeGreaterThan(before))
    expect(screen.queryByText(/cambiado/)).toBeNull()
  })

  it('not an administrator any more: her kept invitation links go', async () => {
    window.localStorage.setItem('oqupa.inviteLinks.ada', '{}')
    svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin: false, titular: false } } })
    renderPage()
    await waitFor(() => expect(window.localStorage.getItem('oqupa.inviteLinks.ada')).toBeNull())
  })
})
