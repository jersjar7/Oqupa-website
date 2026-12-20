// @vitest-environment jsdom
// VAR-60 (m-w-groups) — Grupos on a phone with the drawn shell: no back link in the page
// (the header has it), NUEVO GRUPO in the title row, the drawn one-line subtitle.
import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Row } from '../../services/negocioService'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'
import { listingRecordFrom, type ListingRecord } from '../../lib/groupNumbers'

const pro = vi.hoisted(() => ({ on: true }))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => pro.on }))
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
import { PhoneProSlotProvider } from '@/app/components/shell/phonePro'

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
  pro.on = true
  svc.list.mockResolvedValue({ ok: true, truncated: false, listings: ROWS.map((r) => ({ id: r.id, status: r.status, aTuCargo: false })) })
  svc.rows.mockImplementation(async (listed: Array<{ id: string }>) => ROWS.filter((r) => listed.some((l) => l.id === r.id)))
  svc.team.mockResolvedValue({ ok: true, team: team() })
  svc.groups.mockResolvedValue({ ok: true, groups: GROUPS })
  svc.bulk.mockImplementation(async (_inm: string, ids: string[]) => ({ items: ids.map((id) => ({ id, applied: true, eventId: `e_${id}`, message: null })), lost: false, refusal: null }))
  svc.records.mockImplementation(async (ids: string[]) => new Map(ids.map((id, i) => [id, record(id, (k) => (k + i) % 4)])))
  svc.teamNumbers.mockResolvedValue('none')
})
afterEach(cleanup)

function Slot({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  return <><div data-testid="title-slot" ref={setEl} /><PhoneProSlotProvider value={el}>{children}</PhoneProSlotProvider></>
}
const at = () => render(
  <MemoryRouter initialEntries={['/app/grupos']}>
    <Slot><Routes><Route path="/app/grupos" element={<GruposPage inmId="inmA" inmName="Sol del Norte" />} /></Routes></Slot>
  </MemoryRouter>,
)

describe('m-w-groups — Grupos with the phone shell', () => {
  it('NUEVO GRUPO sits in the title row and the page has no back link of its own', async () => {
    at()
    await screen.findByRole('list', { name: 'Grupos' })
    const slot = screen.getByTestId('title-slot')
    expect(within(slot).getByRole('button', { name: /Nuevo grupo/ })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Sol del Norte' })).toBeNull()
  })
  it('the subtitle is the drawn line', async () => {
    at()
    await screen.findByRole('list', { name: 'Grupos' })
    expect(meta.last?.subtitle).toBe('Junta propiedades para verlas y medirlas juntas.')
  })
  it('switch off: the page keeps its own back link and long line', async () => {
    pro.on = false
    at()
    await screen.findByRole('list', { name: 'Grupos' })
    expect(screen.getByRole('link', { name: 'Sol del Norte' }).getAttribute('href')).toBe('/app/negocio')
    expect(meta.last?.subtitle).toContain('un proyecto, una zona')
  })
})
