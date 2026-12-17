// @vitest-environment jsdom
// NEG-37 — Grupos (w-groups) and a group's numbers (w-x-groupnums). The gate,
// on the screen: «Proyecto Los Ejidos» made from 8 listings in one request;
// its weekly bars add up to its 30-day «Las abrieron»; Grupos' cards and «Sin
// grupo» add up to the whole. A lapsed plan or a missing group leaves.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Row } from '../../services/negocioService'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'
import { listingRecordFrom, type ListingRecord } from '../../lib/groupNumbers'

const meta = vi.hoisted(() => ({ last: null as null | { title: string; subtitle?: string } }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { meta.last = m } }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))

const svc = vi.hoisted(() => ({
  list: vi.fn(), rows: vi.fn(), team: vi.fn(), groups: vi.fn(), create: vi.fn(), bulk: vi.fn(), records: vi.fn(), teamNumbers: vi.fn(), keys: 0,
}))
vi.mock('../../services/negocioService', async (orig) => ({
  ...(await orig<typeof import('../../services/negocioService')>()),
  listCompanyListings: (...a: unknown[]) => svc.list(...a),
  loadRows: (...a: unknown[]) => svc.rows(...a),
  readListingRecords: (...a: unknown[]) => svc.records(...a),
  readTeamNumbers: (...a: unknown[]) => svc.teamNumbers(...a),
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

import GruposPage from '../GruposPage'
import GrupoPage from '../GrupoPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const numbers = (seen: number) => ({ from: '2026-11-14', to: '2026-12-13', totals: { shown: seen * 10, seen, saved: 1, whatsapp: 0 }, previous: null })
const row = (id: string, over: Partial<Row> = {}): Row => ({
  id, status: 'active', asesorUid: 'diego', price: { amount: 96000, currency: 'USD' }, operationType: 'venta',
  propertyType: 'casa', rentalDurationType: null, district: 'Castilla', urbanizacion: null, photoKey: `p_${id}`,
  boosted: false, aTuCargo: false, numbers: numbers(3), version: 3, groupId: null, ...over,
})
// Ten listings: 8 in Los Ejidos, 1 in Alquileres, 1 without a group.
const ROWS: Row[] = [
  ...Array.from({ length: 8 }, (_, i) => row(`E${i + 1}`, { groupId: 'g1', numbers: numbers(i + 1) })),
  row('A1', { groupId: 'g2', numbers: numbers(5) }),
  row('S1', { numbers: numbers(7) }),
]
const team = (plan: 'negocio' | 'paused' = 'negocio'): Team => ({
  name: 'Sol del Norte', me: { uid: 'carla', titular: true },
  places: { plan, seats: 5, used: 3, held: 0, free: 2 }, canInvite: true, canInviteNonAttendingAdmin: true,
  members: [
    { uid: 'carla', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: true },
    { uid: 'diego', name: 'Diego Paz', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false },
  ],
  invitations: [],
  requests: [],
})
const GROUPS = [{ id: 'g2', name: 'Alquileres', count: 1 }, { id: 'g1', name: 'Proyecto Los Ejidos', count: 8 }]

/** A night's record: 90 days of opens, periods cut from them (as the server does). */
function record(id: string, perDay: (k: number) => number, today = '2026-12-14'): ListingRecord {
  const seen = Array.from({ length: 90 }, (_, k) => perDay(k))
  const sum = (from: number) => seen.slice(from).reduce((s, v) => s + v, 0)
  const block = (from: string, k: number) => ({ from, to: '2026-12-13', totals: { shown: sum(90 - k) * 10, seen: sum(90 - k), saved: 1, whatsapp: 1 }, previous: { shown: 1, seen: 1, saved: 0, whatsapp: 0 } })
  return listingRecordFrom(id, { today, series: { start: '2026-09-15', seen }, periods: { 7: block('2026-12-07', 7), 30: block('2026-11-14', 30), 90: block('2026-09-15', 90) } })!
}

beforeEach(() => {
  svc.keys = 0
  for (const f of [svc.list, svc.rows, svc.team, svc.groups, svc.create, svc.bulk, svc.records, svc.teamNumbers]) f.mockReset()
  meta.last = null
  svc.list.mockResolvedValue({ ok: true, truncated: false, listings: ROWS.map((r) => ({ id: r.id, status: r.status, aTuCargo: false })) })
  svc.rows.mockImplementation(async (listed: Array<{ id: string }>) => ROWS.filter((r) => listed.some((l) => l.id === r.id)))
  svc.team.mockResolvedValue({ ok: true, team: team() })
  svc.groups.mockResolvedValue({ ok: true, groups: GROUPS })
  svc.bulk.mockImplementation(async (_inm: string, ids: string[]) => ({ items: ids.map((id) => ({ id, applied: true, eventId: `e_${id}`, message: null })), lost: false, refusal: null }))
  svc.records.mockImplementation(async (ids: string[]) => new Map(ids.map((id, i) => [id, record(id, (k) => (k + i) % 4)])))
  svc.teamNumbers.mockResolvedValue('none')
})
afterEach(cleanup)

const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/app/grupos" element={<GruposPage inmId="inmA" inmName="Sol del Norte" />} />
      <Route path="/app/grupos/:groupId" element={<GrupoPage inmId="inmA" groupId={path.split('/')[3] ?? ''} />} />
      <Route path="/app/listings" element={<div>PROPIEDADES</div>} />
    </Routes>
  </MemoryRouter>,
)

describe('Grupos (w-groups)', () => {
  it('each group with its listings, photos and 30 days; the groups and Sin grupo add up to the whole', async () => {
    at('/app/grupos')
    const list = await screen.findByRole('list', { name: 'Grupos' })
    const tiles = within(list).getAllByRole('listitem')
    expect(tiles.map((t) => t.querySelector('h2')!.textContent)).toEqual(['Alquileres', 'Proyecto Los Ejidos'])
    const ejidos = tiles[1]!
    expect(ejidos.querySelector('[data-num="count"]')!.textContent).toBe('8 propiedades')
    expect(ejidos.querySelector('[data-num="seen"]')!.textContent).toBe('36') // 1+…+8
    expect(ejidos.querySelector('[data-num="shown"]')!.textContent).toBe('360')
    expect(ejidos.querySelectorAll('img')).toHaveLength(3)
    const groupsSeen = tiles.reduce((s, t) => s + Number(t.querySelector('[data-num="seen"]')!.textContent), 0)
    expect(groupsSeen + 7).toBe(ROWS.reduce((s, r) => s + r.numbers!.totals.seen, 0))
    expect(within(ejidos).getByRole('link', { name: 'Ver números del grupo Proyecto Los Ejidos' }).getAttribute('href')).toBe('/app/grupos/g1')
    expect(meta.last?.title).toBe('Grupos')
  })

  it('Nuevo grupo: a name and 8 listings, made in one request each (create, then one move of eight)', async () => {
    svc.groups.mockResolvedValue({ ok: true, groups: [] })
    svc.create.mockResolvedValue({ ok: true, groupId: 'gNew' })
    at('/app/grupos')
    fireEvent.click(await screen.findByRole('button', { name: /Nuevo grupo/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Nombre'), { target: { value: 'Proyecto Los Ejidos' } })
    // The eight of Los Ejidos (in the gate, picked by zone); none is in a group yet here.
    for (let i = 1; i <= 8; i += 1) fireEvent.click(within(dialog).getAllByRole('checkbox')[i - 1]!)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear con 8' }))
    await waitFor(() => expect(svc.bulk).toHaveBeenCalledTimes(1))
    expect(svc.create).toHaveBeenCalledWith('inmA', 'Proyecto Los Ejidos', expect.any(String))
    const [, ids, action] = svc.bulk.mock.calls[0]!
    expect(ids).toHaveLength(8)
    expect(action).toEqual({ action: 'setGroup', groupId: 'gNew' })
    expect(await screen.findByText('8 movidas a Proyecto Los Ejidos')).toBeTruthy()
  })

  it('a lost answer to the move: the window stays, and Crear again only moves (never a second group)', async () => {
    svc.groups.mockResolvedValue({ ok: true, groups: [] })
    svc.create.mockResolvedValue({ ok: true, groupId: 'gNew' })
    svc.bulk.mockResolvedValueOnce({ items: [], lost: true, refusal: null })
    at('/app/grupos')
    fireEvent.click(await screen.findByRole('button', { name: /Nuevo grupo/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Nombre'), { target: { value: 'Alquileres' } })
    fireEvent.click(within(dialog).getAllByRole('checkbox')[0]!)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear con 1' }))
    expect(await within(dialog).findByRole('alert')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear con 1' }))
    await waitFor(() => expect(svc.bulk).toHaveBeenCalledTimes(2))
    expect(svc.create).toHaveBeenCalledTimes(1)
    expect(svc.bulk.mock.calls[1]![3](0)).toBe(svc.bulk.mock.calls[0]![3](0))
  })

  it('no group yet: only Nuevo grupo (the empty card: gruposAlign, F40)', async () => {
    svc.groups.mockResolvedValue({ ok: true, groups: [] })
    at('/app/grupos')
    expect(await screen.findByRole('button', { name: /Nuevo grupo/ })).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Grupos' })).toBeNull()
  })

  it('a plan no longer on Negocio: Propiedades', async () => {
    svc.team.mockResolvedValue({ ok: true, team: team('paused') })
    at('/app/grupos')
    expect(await screen.findByText('PROPIEDADES')).toBeTruthy()
  })

  it('a read that fails: the error with Reintentar, never empty groups', async () => {
    svc.groups.mockResolvedValue({ ok: false, thrown: true, code: 'error', reason: null, message: 'x', extra: {} })
    at('/app/grupos')
    expect(await screen.findByText('No pudimos cargar tus grupos.')).toBeTruthy()
  })
})

describe("A group's numbers (w-x-groupnums)", () => {
  it('the bars add up to the «Las abrieron» card, for every period (the gate)', async () => {
    at('/app/grupos/g1')
    await screen.findByTestId('group-weeks')
    expect(meta.last).toEqual({ title: 'Proyecto Los Ejidos', subtitle: '8 propiedades · últimos 30 días' })
    for (const label of ['30 días', '7 días', '90 días']) {
      if (label !== '30 días') {
        fireEvent.click(screen.getByRole('button', { name: /^Periodo:/ }))
        fireEvent.click(await screen.findByRole('menuitemradio', { name: label }))
      }
      await waitFor(() => expect(screen.getByRole('button', { name: `Periodo: ${label}` })).toBeTruthy())
      const card = screen.getByTestId('numbers-totals').querySelectorAll('[data-value]')[1]!.textContent
      const bars = within(screen.getByTestId('group-weeks')).getAllByRole('listitem')
      // Each bar says «14 nov · 2 veces».
      const sum = bars.reduce((s, b) => s + Number((b.getAttribute('aria-label') ?? '').match(/· ([\d,]+) vec/)![1]!.replace(/,/g, '')), 0)
      expect(sum).toBe(Number(card!.replace(/,/g, '')))
    }
  })

  it('«Las que más abrieron»: four listings, most first; «Ver las 8» shows them all', async () => {
    at('/app/grupos/g1')
    const table = await screen.findByRole('table', { name: 'Las que más abrieron' })
    const values = () => within(table).getAllByRole('row').slice(1).map((r) => Number(r.querySelector('[data-num="seen"]')!.textContent))
    expect(values()).toHaveLength(4)
    expect([...values()].sort((a, b) => b - a)).toEqual(values())
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 8' }))
    expect(values()).toHaveLength(8)
    expect(within(table).getAllByRole('row')[1]!.textContent).toContain('Diego')
  })

  it('«Agregar propiedades» opens Propiedades on Sin grupo, carrying the group (batch 4, F39)', async () => {
    at('/app/grupos/g1')
    const link = await screen.findByRole('link', { name: /Agregar propiedades/ })
    expect(link.getAttribute('href')).toBe('/app/listings?grupo=none&agregar=g1')
  })

  it('a listing with no record yet (or from an older night) shows «—» and is left out of the sums', async () => {
    svc.records.mockImplementation(async (ids: string[]) => new Map(ids.map((id, i) => [id, i === 0 ? null : i === 1 ? record(id, () => 9, '2026-12-13') : record(id, () => 1)])))
    at('/app/grupos/g1')
    await screen.findByTestId('group-weeks')
    const seenCard = screen.getByTestId('numbers-totals').querySelectorAll('[data-value]')[1]!.textContent
    expect(seenCard).toBe('180') // 6 listings × 30 days × 1
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 8' }))
    expect(screen.getByText(/todavía sin números/)).toBeTruthy()
  })

  it('no records at all: «Tus números aparecen mañana», no zeros', async () => {
    svc.records.mockImplementation(async (ids: string[]) => new Map(ids.map((id) => [id, null])))
    at('/app/grupos/g1')
    expect(await screen.findByText('Tus números aparecen mañana')).toBeTruthy()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
  })

  it('a group that is not hers (or gone): back to Grupos', async () => {
    at('/app/grupos/gX')
    await waitFor(() => expect(svc.groups).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByTestId('group-weeks')).toBeNull())
  })
})
