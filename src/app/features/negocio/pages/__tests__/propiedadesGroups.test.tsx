// @vitest-environment jsdom
// LST-05 — Propiedades with groups and bulk actions (concept w-props,
// w-x-movegroup, w-x-newgroup, w-x-assign; the toast with Deshacer of the
// component board). The gate, on the screen: tick 6, «Mover a grupo» and
// «Asignar asesor» each send ONE request for the six; «Pausar» acts at once;
// Deshacer undoes the batch. Off (switch, plan, an asesor): as before.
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
const team = (plan: 'negocio' | 'paused' = 'negocio'): Team => ({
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
const allApplied = (ids: string[]) => ({ items: ids.map((id) => ({ id, applied: true, eventId: `e_${id}`, message: null })), lost: false, refusal: null })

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

const renderProps = (over: { role?: 'admin' | 'asesor'; groups?: boolean } = {}) => render(
  <MemoryRouter><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role={over.role ?? 'admin'} groups={over.groups ?? true} /></MemoryRouter>,
)
const table = () => screen.getByRole('table', { name: 'Propiedades' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const tick = (indexes: number[]) => { for (const i of indexes) fireEvent.click(within(bodyRows()[i]!).getByRole('checkbox')) }

describe('Propiedades — groups and bulk actions (LST-05)', () => {
  it('the Grupo column shows each listing\'s group; the Grupo filter narrows to one', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    expect(within(table()).getByRole('columnheader', { name: 'Grupo' })).toBeTruthy()
    await waitFor(() => expect(bodyRows()[0]!.textContent).toContain('Proyecto Los Ejidos'))
    fireEvent.click(screen.getByRole('button', { name: 'Grupo' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Proyecto Los Ejidos' }))
    expect(bodyRows()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Grupo: Proyecto Los Ejidos' })).toBeTruthy()
  })

  it('the gate: 6 ticked, «Mover a grupo» → one request for the six, toast with Deshacer undoing the batch', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    await waitFor(() => expect(bodyRows()[0]!.textContent).toContain('Proyecto Los Ejidos'))
    tick([1, 2, 3, 4, 5, 6])
    const bar = screen.getByTestId('props-bulk')
    expect(bar.textContent).toContain('6 seleccionadas')
    fireEvent.click(within(bar).getByRole('button', { name: /Mover a grupo/ }))
    const dialog = screen.getByRole('dialog', { name: 'Mover 6 a un grupo' })
    expect(within(dialog).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Proyecto Los Ejidos', 'Alquileres'])
    expect(within(dialog).getByText('12 propiedades')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('radio', { name: /Proyecto Los Ejidos/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mover' }))
    await waitFor(() => expect(screen.getByText('6 movidas a Proyecto Los Ejidos')).toBeTruthy())
    expect(svc.bulk).toHaveBeenCalledTimes(1)
    expect(svc.bulk.mock.calls[0]!.slice(0, 3)).toEqual(['inmA', ['L2', 'L3', 'L4', 'L5', 'L6', 'L7'], { action: 'setGroup', groupId: 'g1' }])
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(svc.bulk).toHaveBeenCalledTimes(2))
    expect(svc.bulk.mock.calls[1]!.slice(0, 3)).toEqual(['inmA', ['e_L2', 'e_L3', 'e_L4', 'e_L5', 'e_L6', 'e_L7'], { action: 'undo' }])
  })

  it('the gate: 6 ticked, «Asignar asesor» → ONE request (never one per listing)', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([0, 1, 2, 3, 4, 5])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Asignar asesor/ }))
    const dialog = screen.getByRole('dialog', { name: '¿Quién atiende estas 6?' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Lucía Ramos/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Asignar a Lucía' }))
    await waitFor(() => expect(screen.getByText('6 asignadas a Lucía')).toBeTruthy())
    expect(svc.assign).not.toHaveBeenCalled()
    expect(svc.bulk).toHaveBeenCalledTimes(1)
    expect(svc.bulk.mock.calls[0]![2]).toEqual({ action: 'assign', asesorUid: 'lucia' })
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeTruthy()
  })

  it('«Pausar» acts at once on the available ones, with what each row showed', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2, 5]) // L6 is paused already
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    await waitFor(() => expect(screen.getByText('2 pausadas')).toBeTruthy())
    expect(svc.bulk.mock.calls[0]!.slice(1, 3)).toEqual([['L2', 'L3'], {
      action: 'pause', expected: { L2: { version: 3, status: 'active' }, L3: { version: 3, status: 'active' } },
    }])
  })

  it('a listing that changed meanwhile: the count, and it stays ticked (batch 4, F38 — more in propiedadesAlign)', async () => {
    svc.bulk.mockResolvedValueOnce({ items: [{ id: 'L2', applied: true, code: null, eventId: 'e', message: null }, { id: 'L3', applied: false, code: 'stale', eventId: null, message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' }], lost: false, refusal: null })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    await waitFor(() => expect(screen.getByText('Propiedad pausada. 1 cambió y sigue marcada.')).toBeTruthy())
  })

  it('«Nuevo grupo» from Mover: a name, the ticked ones already ticked, search by zone; created then moved', async () => {
    svc.create.mockResolvedValue({ ok: true, groupId: 'g9' })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    await waitFor(() => expect(bodyRows()[0]!.textContent).toContain('Proyecto Los Ejidos'))
    tick([1, 2])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Mover a grupo/ }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Mover 2 a un grupo' })).getByRole('button', { name: 'Nuevo grupo' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nuevo grupo' })
    expect(within(dialog).getByRole('button', { name: 'Crear con 2' })).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('Agrega propiedades'), { target: { value: 'veintiseis' } })
    const list = within(dialog).getByRole('list', { name: 'Propiedades' })
    // The two ticked stay; the search finds the one in Veintiséis de Octubre (accents aside).
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    fireEvent.click(within(list).getByRole('checkbox', { name: /Veintiséis de Octubre/ }))
    fireEvent.change(within(dialog).getByLabelText('Nombre'), { target: { value: '  Proyecto   Miraflores ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear con 3' }))
    await waitFor(() => expect(screen.getByText('3 movidas a Proyecto Miraflores')).toBeTruthy())
    expect(svc.create.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', 'Proyecto Miraflores'])
    expect(svc.bulk.mock.calls[0]!.slice(1, 3)).toEqual([['L2', 'L3', 'L7'], { action: 'setGroup', groupId: 'g9' }])
  })

  it('row menu «Mover a grupo»: the group it is in is marked and cannot be picked again', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()[0]!.textContent).toContain('Proyecto Los Ejidos'))
    fireEvent.click(within(bodyRows()[0]!).getByRole('button', { name: /^Opciones de/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mover a grupo' }))
    const dialog = screen.getByRole('dialog', { name: 'Mover a un grupo' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Proyecto Los Ejidos/ }))
    expect(within(dialog).getByText('Está aquí · 8 propiedades')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Mover' }).getAttribute('aria-disabled')).toBe('true')
  })

  // A lapsed plan has no tick boxes at all since batch 4 (H4): propiedadesAlign.test.tsx.
  it.each([
    ['the switch off', { groups: false }, 'negocio'],
  ] as const)('%s: no Grupo column, no Mover or Pausar; Asignar as before (one command per listing)', async (_n, props, plan) => {
    svc.team.mockResolvedValue({ ok: true, team: team(plan) })
    svc.assign.mockResolvedValue({ ok: true })
    renderProps(props)
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    expect(within(table()).queryByRole('columnheader', { name: 'Grupo' })).toBeNull()
    tick([1])
    const bar = screen.getByTestId('props-bulk')
    expect(within(bar).queryByRole('button', { name: /Mover a grupo/ })).toBeNull()
    expect(within(bar).queryByRole('button', { name: /Pausar/ })).toBeNull()
    expect(svc.groups).not.toHaveBeenCalled()
  })

  it('an asesor: none of it', async () => {
    renderProps({ role: 'asesor' })
    await waitFor(() => expect(screen.queryByRole('table')).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Grupo' })).toBeNull()
    expect(svc.groups).not.toHaveBeenCalled()
  })
})

// NEG-37: a group's «Agregar propiedades» opens Propiedades on «Sin grupo».
describe('?grupo=none (from a group\'s numbers)', () => {
  it('opens on the listings without a group', async () => {
    render(
      <MemoryRouter initialEntries={['/app/listings?grupo=none']}>
        <PropiedadesPage inmId="inmA" inmName="Sol del Norte" role="admin" groups />
      </MemoryRouter>,
    )
    await waitFor(() => expect(bodyRows()).toHaveLength(ROWS.filter((r) => !r.groupId).length))
    expect(screen.getByRole('button', { name: 'Grupo: Sin grupo' })).toBeTruthy()
  })
  it('the switch off: the address changes nothing', async () => {
    render(
      <MemoryRouter initialEntries={['/app/listings?grupo=none']}>
        <PropiedadesPage inmId="inmA" inmName="Sol del Norte" role="admin" groups={false} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(bodyRows()).toHaveLength(ROWS.length))
  })
})
