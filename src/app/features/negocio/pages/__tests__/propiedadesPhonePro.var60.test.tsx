// @vitest-environment jsdom
// VAR-60 (m-w-props) — Propiedades on a phone with the drawn shell: one row per
// listing with its tick, photo, price, place and «Lucía · Disponible»; the
// filter chips in one strip; «N seleccionadas · Seleccionar todas»; and the dark
// bar (Mover a grupo / Asignar asesor / Pausar, ✕). The actions are the same
// ones as on a computer. Off, or on a computer: the table, as before.
import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Row } from '../../services/negocioService'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'

const pro = vi.hoisted(() => ({ on: true }))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => pro.on }))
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
import { PhoneProSlotProvider } from '@/app/components/shell/phonePro'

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
beforeEach(() => { pro.on = true })


function Slot({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  return <><div data-testid="title-slot" ref={setEl} /><PhoneProSlotProvider value={el}>{children}</PhoneProSlotProvider></>
}
const renderProps = (over: { role?: 'admin' | 'asesor'; groups?: boolean } = {}) => render(
  <MemoryRouter><Slot><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role={over.role ?? 'admin'} groups={over.groups ?? true} /></Slot></MemoryRouter>,
)
const cards = () => screen.getAllByTestId('prop-card')

describe('m-w-props — Propiedades with the phone shell', () => {
  it('one card per listing instead of the table, PUBLICAR in the title row', async () => {
    renderProps()
    await waitFor(() => expect(cards()).toHaveLength(7))
    expect(screen.queryByRole('table')).toBeNull()
    const publish = within(screen.getByTestId('title-slot')).getByRole('link', { name: /Publicar/i })
    expect(publish.getAttribute('href')).toBe('/app/listings/new')
  })
  it('a card says price, place, her asesor and the status word', async () => {
    renderProps()
    await waitFor(() => expect(cards()).toHaveLength(7))
    const first = cards()[0]!
    expect(first.textContent).toContain('US$ 96,000')
    expect(first.textContent).toContain('Casa · Castilla')
    expect(first.textContent).toContain('Diego')
    expect(first.textContent).toContain('Disponible')
    expect(cards()[5]!.textContent).toContain('Pausada')
  })
  it('the status word is never cut with an ellipsis: the line wraps instead', async () => {
    renderProps()
    await waitFor(() => expect(cards()).toHaveLength(7))
    const word = within(cards()[0]!).getByText('Disponible')
    expect(word.parentElement!.className).not.toContain('truncate')
    expect(word.parentElement!.className).toContain('flex-wrap')
  })
  it('«Seleccionar todas» ticks every card and the line counts them', async () => {
    renderProps()
    await waitFor(() => expect(cards()).toHaveLength(7))
    expect(screen.queryByText(/seleccionadas/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar todas' }))
    expect(screen.getByText('7 seleccionadas')).toBeTruthy()
    expect(within(cards()[2]!).getByRole('checkbox').getAttribute('aria-checked') ?? (within(cards()[2]!).getByRole('checkbox') as HTMLInputElement).checked).toBeTruthy()
  })
  it('the dark bar does the same one request as on a computer', async () => {
    renderProps()
    await waitFor(() => expect(cards()).toHaveLength(7))
    // The group list loads after the cards (an effect that waits on the plan). Clicking
    // «Mover a grupo» before it lands opens «crear grupo» instead, so let it settle first.
    await waitFor(() => expect(svc.groups).toHaveBeenCalled())
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    for (const i of [1, 2, 3]) fireEvent.click(within(cards()[i]!).getByRole('checkbox'))
    expect(screen.getByText('3 seleccionadas')).toBeTruthy()
    const bar = screen.getByTestId('props-bulk')
    fireEvent.click(within(bar).getByRole('button', { name: /Mover a grupo/ }))
    const dialog = screen.getByRole('dialog', { name: 'Mover 3 a un grupo' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Alquileres/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mover' }))
    await waitFor(() => expect(svc.bulk).toHaveBeenCalledTimes(1))
    expect(svc.bulk.mock.calls[0]!.slice(0, 3)).toEqual(['inmA', ['L2', 'L3', 'L4'], { action: 'setGroup', groupId: 'g2' }])
  })
  it('✕ clears the selection', async () => {
    renderProps()
    await waitFor(() => expect(cards()).toHaveLength(7))
    fireEvent.click(within(cards()[0]!).getByRole('checkbox'))
    fireEvent.click(within(screen.getByTestId('props-bulk')).getByRole('button', { name: 'Quitar la selección' }))
    expect(screen.queryByTestId('props-bulk')).toBeNull()
  })
  it('switch off: the table, as before', async () => {
    pro.on = false
    renderProps()
    await waitFor(() => expect(screen.getByRole('table', { name: 'Propiedades' })).toBeTruthy())
    expect(screen.queryAllByTestId('prop-card')).toHaveLength(0)
  })
})
