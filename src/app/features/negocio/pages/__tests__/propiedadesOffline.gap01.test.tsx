// @vitest-environment jsdom
// GAP-01 (concept F81, w-offline): Pausar on ticked listings with no
// connection — on a computer the offline bar says «No se pudo pausar: las N
// siguen marcadas.» and they stay ticked; switch off, the toast as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Row } from '../../services/negocioService'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'

const sw = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => name === 'webFirstVisit' && sw.on,
}))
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
import { useOfflineNotice } from '@/app/features/firstVisit/offlineNotice'
import OfflineBar from '@/app/features/firstVisit/OfflineBar'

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
afterEach(() => {
  cleanup()
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  useOfflineNotice.getState().clear()
  sw.on = true
})

// The /app shell draws the bar once the connection drops (DashboardShell).
const renderProps = (over: { role?: 'admin' | 'asesor'; groups?: boolean; bar?: boolean } = {}) => render(
  <MemoryRouter>
    {over.bar && <OfflineBar onRetry={() => {}} />}
    <PropiedadesPage inmId="inmA" inmName="Sol del Norte" role={over.role ?? 'admin'} groups={over.groups ?? true} />
  </MemoryRouter>,
)
const table = () => screen.getByRole('table', { name: 'Propiedades' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const tick = (indexes: number[]) => { for (const i of indexes) fireEvent.click(within(bodyRows()[i]!).getByRole('checkbox')) }

const lostAll = (ids: string[]) => ({ items: ids.map((id) => ({ id, applied: false, code: 'lost', eventId: null, message: null })), lost: true, refusal: null })

describe('Pausar with no connection (GAP-01, w-offline)', () => {
  it('on a computer: the bar says it, no toast, and the three stay ticked', async () => {
    svc.bulk.mockImplementationOnce(async (_inm: string, ids: string[]) => lostAll(ids))
    renderProps({ bar: true })
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2, 3])
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    await waitFor(() => expect(useOfflineNotice.getState().failure).toBe('No se pudo pausar: las 3 siguen marcadas.'))
    expect(screen.getAllByRole('status').some((s) => s.textContent?.includes('Te mostramos lo último que viste. No se pudo pausar: las 3 siguen marcadas.'))).toBe(true)
    expect(screen.queryByText('No pudimos completar esto. Vuelve a intentarlo.')).toBeNull()
    expect(screen.getByTestId('props-bulk').textContent).toContain('3 seleccionadas')
  })

  it('offline but no bar on the screen yet: the toast, never silence', async () => {
    svc.bulk.mockImplementationOnce(async (_inm: string, ids: string[]) => lostAll(ids))
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2, 3])
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    await waitFor(() => expect(screen.getByText('No pudimos completar esto. Vuelve a intentarlo.')).toBeTruthy())
  })

  it('switch off: the toast, as before', async () => {
    sw.on = false
    svc.bulk.mockImplementationOnce(async (_inm: string, ids: string[]) => lostAll(ids))
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2, 3])
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    await waitFor(() => expect(screen.getByText('No pudimos completar esto. Vuelve a intentarlo.')).toBeTruthy())
    expect(useOfflineNotice.getState().failure).toBeNull()
  })

  it('online, a lost answer keeps the toast', async () => {
    svc.bulk.mockImplementationOnce(async (_inm: string, ids: string[]) => lostAll(ids))
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(7))
    tick([1, 2])
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: /Pausar/ }))
    await waitFor(() => expect(screen.getByText('No pudimos completar esto. Vuelve a intentarlo.')).toBeTruthy())
  })
})
