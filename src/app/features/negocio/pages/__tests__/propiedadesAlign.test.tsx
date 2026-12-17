// @vitest-environment jsdom
// Batch 4 (2026-12-17) — Propiedades as the concept draws it now:
//   F38 w-props-partial   an action that went through for some: the count,
//                         DESHACER for those, only the rest left ticked, each
//                         with its reason on its row
//   H4  w-props-lapsed    the Negocio plan ended: why (a banner), no ticking
//   F39 w-props-addto     «Agregar propiedades» from a group: the group carried
//                         through, one action into it
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Row } from '../../services/negocioService'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'

vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { name: 'Carla Zapata' }, firebaseUser: { uid: 'carla' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))

const svc = vi.hoisted(() => ({
  list: vi.fn(), rows: vi.fn(), assign: vi.fn(), team: vi.fn(), groups: vi.fn(), create: vi.fn(), bulk: vi.fn(), keys: 0,
}))
vi.mock('../../services/negocioService', async (orig) => ({
  ...(await orig<typeof import('../../services/negocioService')>()),
  listCompanyListings: (...a: unknown[]) => svc.list(...a),
  loadRows: (...a: unknown[]) => svc.rows(...a),
  assignAsesor: (...a: unknown[]) => svc.assign(...a),
  newIdempotencyKey: () => `key-${++svc.keys}`,
}))
vi.mock('../../services/groupsService', async (orig) => ({
  ...(await orig<typeof import('../../services/groupsService')>()),
  listGroups: (...a: unknown[]) => svc.groups(...a),
  createGroup: (...a: unknown[]) => svc.create(...a),
  runBulk: (...a: unknown[]) => svc.bulk(...a),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: (...a: unknown[]) => svc.team(...a),
}))

import PropiedadesPage from '../PropiedadesPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const row = (id: string, over: Partial<Row> = {}): Row => ({
  id, status: 'active', asesorUid: 'diego', price: { amount: 96000, currency: 'USD' }, operationType: 'venta',
  propertyType: 'casa', rentalDurationType: null, district: 'Castilla', urbanizacion: null, photoKey: null,
  boosted: false, aTuCargo: false, numbers: null, version: 3, groupId: null, ...over,
})
const ROWS: Row[] = [
  row('L1', { groupId: 'g1' }), row('L2'), row('L3'), row('L4', { district: 'Piura' }), row('L5'), row('L6', { status: 'deactivated' }), row('L7', { district: 'Veintiséis de Octubre' }),
]
const team = (plan: 'negocio' | 'paused' | 'gratis' = 'negocio'): Team => ({
  name: 'Sol del Norte', me: { uid: 'carla', titular: true },
  places: { plan, seats: 5, used: 3, held: 0, free: 2 }, canInvite: true, canInviteNonAttendingAdmin: true,
  members: [
    { uid: 'carla', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: true },
    { uid: 'lucia', name: 'Lucía Ramos', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false },
    { uid: 'diego', name: 'Diego Paz', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false },
  ],
  invitations: [],
  requests: [],
})
const GROUPS = [{ id: 'g1', name: 'Proyecto Los Ejidos', count: 8 }, { id: 'g2', name: 'Alquileres', count: 12 }]
const ok = (id: string) => ({ id, applied: true, code: null, eventId: `e_${id}`, message: null })
const no = (id: string, code: string, message: string) => ({ id, applied: false, code, eventId: null, message })
const allApplied = (ids: string[]) => ({ items: ids.map(ok), lost: false, refusal: null })
const STALE = 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.'

beforeEach(() => {
  svc.keys = 0
  for (const f of [svc.list, svc.rows, svc.assign, svc.team, svc.groups, svc.create, svc.bulk]) f.mockReset()
  svc.list.mockResolvedValue({ ok: true, truncated: false, listings: ROWS.map((r) => ({ id: r.id, status: r.status, aTuCargo: false })) })
  svc.rows.mockImplementation(async (listed: Array<{ id: string }>) => ROWS.filter((r) => listed.some((l) => l.id === r.id)))
  svc.team.mockResolvedValue({ ok: true, team: team() })
  svc.groups.mockResolvedValue({ ok: true, groups: GROUPS })
  svc.bulk.mockImplementation(async (_inm: string, ids: string[]) => allApplied(ids))
})
afterEach(cleanup)

const renderProps = (over: { groups?: boolean; path?: string } = {}) => render(
  <MemoryRouter initialEntries={[over.path ?? '/app/listings']}><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role="admin" groups={over.groups ?? true} /></MemoryRouter>,
)
const table = () => screen.getByRole('table', { name: 'Propiedades' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const rowOf = (id: string) => bodyRows().find((r) => r.querySelector(`[data-row="${id}"]`))!
const isTicked = (r: HTMLElement) => within(r).getByRole('checkbox').getAttribute('aria-checked') === 'true'
const tick = (indexes: number[]) => { for (const i of indexes) fireEvent.click(within(bodyRows()[i]!).getByRole('checkbox')) }


describe('F38 — an action that went through for some only', () => {
  it('«Pausar» on 5: 4 paused and unticked, the one that changed stays ticked with its note; DESHACER undoes the 4', async () => {
    svc.bulk.mockResolvedValueOnce({ items: [ok('L2'), no('L3', 'stale', STALE), ok('L4'), ok('L5'), ok('L7')], lost: false, refusal: null })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2, 3, 4, 6])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    expect(await screen.findByText('4 pausadas. 1 cambió y sigue marcada.')).toBeTruthy()
    const checked = bodyRows().filter((r) => isTicked(r))
    expect(checked).toHaveLength(1)
    expect(checked[0]!.textContent).toContain('Cambió mientras tanto')
    expect(screen.getByTestId('props-bulk').textContent).toContain('1 seleccionada')
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(svc.bulk).toHaveBeenCalledTimes(2))
    expect(svc.bulk.mock.calls[1]!.slice(1, 3)).toEqual([['e_L2', 'e_L4', 'e_L5', 'e_L7'], { action: 'undo' }])
  })

  it('«Mover a grupo» partly: the window closes, the count and the reason on the row that stayed', async () => {
    svc.bulk.mockResolvedValueOnce({ items: [ok('L2'), no('L3', 'invalid', 'La propiedad ya está en ese grupo.')], lost: false, refusal: null })
    renderProps()
    await waitFor(() => expect(bodyRows()[0]!.textContent).toContain('Proyecto Los Ejidos'))
    tick([1, 2])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Mover a grupo/ }))
    const dialog = screen.getByRole('dialog', { name: 'Mover 2 a un grupo' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Alquileres/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mover' }))
    expect(await screen.findByText('Movida a Alquileres. 1 no se pudo y sigue marcada.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mover 2 a un grupo' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeTruthy()
    const checked = bodyRows().filter((r) => isTicked(r))
    expect(checked).toHaveLength(1)
    expect(checked[0]!.textContent).toContain('La propiedad ya está en ese grupo.')
  })

  it('«Asignar asesor» partly: the same', async () => {
    svc.bulk.mockResolvedValueOnce({ items: [ok('L1'), ok('L2'), no('L3', 'stale', STALE), no('L4', 'stale', STALE)], lost: false, refusal: null })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([0, 1, 2, 3])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Asignar asesor/ }))
    const dialog = screen.getByRole('dialog', { name: '¿Quién atiende estas 4?' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Lucía Ramos/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Asignar a Lucía' }))
    expect(await screen.findByText('2 asignadas a Lucía. 2 cambiaron y siguen marcadas.')).toBeTruthy()
    expect(screen.getByTestId('props-bulk').textContent).toContain('2 seleccionadas')
  })

  it('none went through: the reason, and every one stays ticked with its note', async () => {
    svc.bulk.mockResolvedValueOnce({ items: [no('L2', 'stale', STALE)], lost: false, refusal: { ok: false, thrown: false, code: 'stale', reason: null, message: STALE, extra: {} } })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    expect(await screen.findByText(STALE)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull()
    expect(rowOf('L2').textContent).toContain('Cambió mientras tanto')
    expect(isTicked(rowOf('L2'))).toBe(true)
  })

  it('unticking a row drops its note', async () => {
    svc.bulk.mockResolvedValueOnce({ items: [ok('L2'), no('L3', 'stale', STALE)], lost: false, refusal: null })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    await screen.findByText('Propiedad pausada. 1 cambió y sigue marcada.')
    fireEvent.click(within(rowOf('L3')).getByRole('checkbox'))
    expect(rowOf('L3').textContent).not.toContain('Cambió mientras tanto')
  })

  it('some answered, then the rest lost: the count and Deshacer for the answered ones; the unanswered stay ticked', async () => {
    svc.bulk.mockResolvedValueOnce({ items: [ok('L2')], lost: true, refusal: null })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    expect(await screen.findByText('Propiedad pausada. 1 no se pudo y sigue marcada.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeTruthy()
    expect(isTicked(rowOf('L3'))).toBe(true)
    expect(isTicked(rowOf('L2'))).toBe(false)
    expect(rowOf('L3').textContent).toContain('No se completó. Vuelve a intentarlo.')
  })

  it('changing a filter unticks everything: an action never reaches a listing she cannot see', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 5])
    expect(screen.getByTestId('props-bulk').textContent).toContain('2 seleccionadas')
    fireEvent.click(screen.getByRole('button', { name: /Disponibles/ }))
    expect(screen.queryByTestId('props-bulk')).toBeNull()
  })
})

describe('H4 — after the Negocio plan ended', () => {
  it('a banner says why; no tick boxes, no Grupo column; one listing still assigned from its ⋯ menu', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team('paused') })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    const banner = await screen.findByRole('region', { name: 'Tu plan Oqupa Negocio terminó' })
    expect(banner.textContent).toContain('Los grupos y las acciones con varias propiedades a la vez están en pausa. Tus grupos se guardan como están y vuelven al renovar. Cada propiedad sigue con sus números.')
    expect(within(table()).queryAllByRole('checkbox')).toHaveLength(0)
    expect(within(table()).queryByRole('columnheader', { name: 'Grupo' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Grupo' })).toBeNull()
    fireEvent.click(within(bodyRows()[0]!).getByRole('button', { name: /^Opciones de/ }))
    expect(screen.getByRole('menuitem', { name: 'Asignar asesor' })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: 'Mover a grupo' })).toBeNull()
  })

  it('never on Negocio (gratis): no banner, as before', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team('gratis') })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    expect(screen.queryByRole('region', { name: 'Tu plan Oqupa Negocio terminó' })).toBeNull()
    expect(within(table()).getAllByRole('checkbox').length).toBeGreaterThan(0)
  })

  it('the switch off: nothing changes, ended plan or not', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team('paused') })
    renderProps({ groups: false })
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    expect(screen.queryByRole('region', { name: 'Tu plan Oqupa Negocio terminó' })).toBeNull()
    expect(within(table()).getAllByRole('checkbox').length).toBeGreaterThan(0)
  })
})

describe('F39 — «Agregar propiedades» from a group', () => {
  it('opens on Sin grupo with a strip naming the group; the bar has one action, into that group', async () => {
    renderProps({ path: '/app/listings?grupo=none&agregar=g1' })
    await waitFor(() => expect(bodyRows()).toHaveLength(ROWS.filter((r) => !r.groupId).length))
    const strip = await screen.findByRole('region', { name: 'Agregar a Proyecto Los Ejidos' })
    expect(strip.textContent).toContain('Marca las propiedades que quieres sumar. Aquí ves las que no están en ningún grupo.')
    expect(within(strip).getByRole('link', { name: 'Volver al grupo' }).getAttribute('href')).toBe('/app/grupos/g1')
    expect(within(table()).queryByRole('columnheader', { name: 'Grupo' })).toBeNull()
    tick([0, 1])
    const bar = screen.getByTestId('props-bulk')
    expect(bar.textContent).toContain('2 seleccionadas')
    const actions = within(bar).getAllByRole('button').filter((b) => b.getAttribute('aria-label') !== 'Quitar la selección')
    expect(actions.map((b) => b.textContent?.trim())).toEqual(['Agregar a Proyecto Los Ejidos'])
    fireEvent.click(actions[0]!)
    expect(await screen.findByText('2 movidas a Proyecto Los Ejidos')).toBeTruthy()
    expect(svc.bulk.mock.calls[0]!.slice(1, 3)).toEqual([['L2', 'L3'], { action: 'setGroup', groupId: 'g1' }])
  })

  it('a group that is not hers: plain Sin grupo, no strip', async () => {
    renderProps({ path: '/app/listings?grupo=none&agregar=gX' })
    await waitFor(() => expect(bodyRows()).toHaveLength(ROWS.filter((r) => !r.groupId).length))
    await waitFor(() => expect(svc.groups).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: /^Agregar a/ })).toBeNull()
  })

  it('the switch off: the address changes nothing', async () => {
    renderProps({ path: '/app/listings?grupo=none&agregar=g1', groups: false })
    await waitFor(() => expect(bodyRows()).toHaveLength(ROWS.length))
    expect(screen.queryByRole('region', { name: /^Agregar a/ })).toBeNull()
  })
})
