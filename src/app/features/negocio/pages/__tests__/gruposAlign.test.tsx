// @vitest-environment jsdom
// Batch 4 (2026-12-17) — Grupos as the concept draws it now:
//   F40 w-groups-empty            no group yet: what a group is for, NUEVO GRUPO
//   F41 w-x-groupnums-nolistings  a group with no listings: AGREGAR PROPIEDADES, no zeros
//   F42 w-x-groupnums-tomorrow    numbers tomorrow, then its listings with «—»
//   F43/F44 w-x-renamegroup(-taken)  Renombrar, and the name already in use
//   L79 m-w-groups                on a phone, back to the inmobiliaria's list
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
  list: vi.fn(), rows: vi.fn(), team: vi.fn(), groups: vi.fn(), create: vi.fn(), rename: vi.fn(), bulk: vi.fn(), records: vi.fn(), teamNumbers: vi.fn(), keys: 0,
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
  renameGroup: (...a: unknown[]) => svc.rename(...a),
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
const GROUPS = [{ id: 'g2', name: 'Alquileres', count: 1 }, { id: 'g1', name: 'Proyecto Los Ejidos', count: 8 }, { id: 'g3', name: 'Proyecto Miraflores', count: 0 }]

/** A night's record: 90 days of opens, periods cut from them (as the server does). */
function record(id: string, perDay: (k: number) => number, today = '2026-12-14'): ListingRecord {
  const seen = Array.from({ length: 90 }, (_, k) => perDay(k))
  const sum = (from: number) => seen.slice(from).reduce((s, v) => s + v, 0)
  const block = (from: string, k: number) => ({ from, to: '2026-12-13', totals: { shown: sum(90 - k) * 10, seen: sum(90 - k), saved: 1, whatsapp: 1 }, previous: { shown: 1, seen: 1, saved: 0, whatsapp: 0 } })
  return listingRecordFrom(id, { today, series: { start: '2026-09-15', seen }, periods: { 7: block('2026-12-07', 7), 30: block('2026-11-14', 30), 90: block('2026-09-15', 90) } })!
}

beforeEach(() => {
  svc.keys = 0
  for (const f of [svc.list, svc.rows, svc.team, svc.groups, svc.create, svc.rename, svc.bulk, svc.records, svc.teamNumbers]) f.mockReset()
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


describe('F40 — Grupos before there are any', () => {
  it('what a group is for, and one action: NUEVO GRUPO', async () => {
    svc.groups.mockResolvedValue({ ok: true, groups: [] })
    at('/app/grupos')
    expect(await screen.findByRole('heading', { name: 'Aún no tienes grupos' })).toBeTruthy()
    expect(screen.getByText('Crea uno y elige sus propiedades. Aquí verás cuántas veces se mostraron y cuántas las abrieron, sumadas.')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Nuevo grupo/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Nuevo grupo/ }))
    expect(await screen.findByRole('dialog', { name: 'Nuevo grupo' })).toBeTruthy()
  })
  it('with groups: no empty card', async () => {
    at('/app/grupos')
    await screen.findByRole('list', { name: 'Grupos' })
    expect(screen.queryByRole('heading', { name: 'Aún no tienes grupos' })).toBeNull()
  })
})

describe('L79 — Grupos on a phone', () => {
  it('a way back to the inmobiliaria\'s list', async () => {
    at('/app/grupos')
    await screen.findByRole('list', { name: 'Grupos' })
    expect(screen.getByRole('link', { name: 'Sol del Norte' }).getAttribute('href')).toBe('/app/negocio')
  })
})

describe('F41 — a group with no listings', () => {
  it('«Este grupo aún no tiene propiedades» and AGREGAR PROPIEDADES into it; no numbers, no period', async () => {
    at('/app/grupos/g3')
    expect(await screen.findByRole('heading', { name: 'Este grupo aún no tiene propiedades' })).toBeTruthy()
    expect(screen.getByText('Agrégalas y aquí verás sus números sumados.')).toBeTruthy()
    const add = screen.getAllByRole('link', { name: /Agregar propiedades/ })
    expect(add).toHaveLength(1)
    expect(add[0]!.getAttribute('href')).toBe('/app/listings?grupo=none&agregar=g3')
    expect(screen.queryByRole('button', { name: /^Periodo:/ })).toBeNull()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
    expect(screen.getByRole('button', { name: /Renombrar/ })).toBeTruthy()
    expect(meta.last).toEqual({ title: 'Proyecto Miraflores', subtitle: '0 propiedades' })
  })
})

describe('F42 — numbers tomorrow', () => {
  it('the card, then its listings, each with «—»', async () => {
    svc.records.mockImplementation(async (ids: string[]) => new Map(ids.map((id) => [id, null])))
    at('/app/grupos/g1')
    expect(await screen.findByText('Tus números aparecen mañana')).toBeTruthy()
    const table = screen.getByRole('table', { name: 'En este grupo' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(8)
    for (const r of rows) expect(r.querySelector('[data-num="seen"]')!.textContent).toBe('—')
    expect(rows[0]!.textContent).toContain('Diego')
    expect(screen.getByText('«—»: todavía sin números; aparecen el día después de sumarla al grupo.')).toBeTruthy()
  })
})

describe('F43/F44 — Renombrar', () => {
  const open = async () => {
    at('/app/grupos/g1')
    fireEvent.click(await screen.findByRole('button', { name: /Renombrar/ }))
    return screen.findByRole('dialog', { name: 'Renombrar grupo' })
  }
  const guardar = (d: HTMLElement) => within(d).getByRole('button', { name: 'Guardar' })
  const off = (b: HTMLElement) => b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true'

  it('the name, «Hasta 60 letras.»; saved: «Grupo renombrado» and the new name', async () => {
    svc.rename.mockResolvedValue({ ok: true, eventId: 'ev' })
    const d = await open()
    const field = within(d).getByLabelText('Nombre') as HTMLInputElement
    expect(field.value).toBe('Proyecto Los Ejidos')
    expect(within(d).getByText('Hasta 60 letras.')).toBeTruthy()
    expect(off(guardar(d))).toBe(true) // unchanged
    svc.groups.mockResolvedValue({ ok: true, groups: GROUPS.map((g) => (g.id === 'g1' ? { ...g, name: 'Proyecto Los Ejidos · etapa 1' } : g)) })
    fireEvent.change(field, { target: { value: 'Proyecto Los Ejidos · etapa 1' } })
    fireEvent.click(guardar(d))
    expect(await screen.findByText('Grupo renombrado')).toBeTruthy()
    expect(svc.rename).toHaveBeenCalledWith('inmA', 'g1', 'Proyecto Los Ejidos · etapa 1', expect.any(String))
    await waitFor(() => expect(meta.last?.title).toBe('Proyecto Los Ejidos · etapa 1'))
    expect(screen.queryByRole('dialog', { name: 'Renombrar grupo' })).toBeNull()
  })

  it('a name she already uses (case and accents aside): «Ya tienes un grupo con ese nombre.», GUARDAR off', async () => {
    const d = await open()
    fireEvent.change(within(d).getByLabelText('Nombre'), { target: { value: ' ALQUILERES ' } })
    expect(within(d).getByText('Ya tienes un grupo con ese nombre.')).toBeTruthy()
    expect(off(guardar(d))).toBe(true)
    expect(svc.rename).not.toHaveBeenCalled()
  })

  it('the server says no: its words in the window, which stays', async () => {
    svc.rename.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: null, message: 'Ya tienes un grupo con ese nombre.', extra: {} })
    const d = await open()
    fireEvent.change(within(d).getByLabelText('Nombre'), { target: { value: 'Otro' } })
    fireEvent.click(guardar(d))
    expect(await within(d).findByText('Ya tienes un grupo con ese nombre.')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Renombrar grupo' })).toBeTruthy()
  })
})
