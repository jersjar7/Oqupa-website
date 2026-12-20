// @vitest-environment jsdom
// VAR-60 (m-w-team, m-w-invite) — Equipo and Invitar on a phone with the drawn shell.
import { useState } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Team } from '../../services/membershipService'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean | 'loading'>, negocio: { status: 'off' } as Record<string, unknown> }))
const pro = vi.hoisted(() => ({ on: true }))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => pro.on }))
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
import { PhoneProSlotProvider } from '@/app/components/shell/phonePro'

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

function Slot({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  return <><div data-testid="title-slot" ref={setEl} /><PhoneProSlotProvider value={el}>{children}</PhoneProSlotProvider></>
}
const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/inmobiliaria/equipo']}>
    <Slot><Routes><Route path="/app/inmobiliaria/equipo" element={<EquipoInmobiliariaPage />} /></Routes></Slot>
  </MemoryRouter>,
)

beforeEach(() => {
  pro.on = true
  state.switches = { ...ON }
  state.negocio = { status: 'off' }
  window.localStorage.clear()
  for (const f of [svc.mine, svc.team, svc.invite, svc.cancel, svc.decide, svc.role, svc.remove, svc.def, neg.list, neg.rows]) f.mockReset()
  svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin: true, attends: true, titular: true }, request: null } })
  svc.team.mockResolvedValue({ ok: true, team: team() })
  neg.list.mockResolvedValue({ ok: true, listings: [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }], truncated: false })
  neg.rows.mockResolvedValue([{ asesorUid: 'bea', district: 'Castilla' }, { asesorUid: 'bea', district: 'Piura' }, { asesorUid: 'bea', district: 'Piura' }, { asesorUid: null, district: 'Piura' }])
})

describe('m-w-team — Equipo with the phone shell', () => {
  it('INVITAR is in the title row; the places line is not under it', async () => {
    renderPage()
    const slot = screen.getByTestId('title-slot')
    await waitFor(() => expect(within(slot).getByRole('button', { name: /Invitar/ })).toBeTruthy())
    expect(screen.queryByTestId('team-places')).toBeNull()
  })
  it('people are cards in one list — name, role · atiende · properties, ⋯ — and no table', async () => {
    renderPage()
    const list = await screen.findByRole('list', { name: 'Equipo' })
    expect(screen.queryByRole('table')).toBeNull()
    const items = within(list).getAllByRole('listitem')
    expect(items[0]!.textContent).toContain('Ada Ruiz')
    expect(items[0]!.textContent).toContain('Administrador · atiende')
    await waitFor(() => expect(items[1]!.textContent).toContain('3 propiedades'))
    expect(within(items[1]!).getByRole('button', { name: 'Opciones de Bea Paz' })).toBeTruthy()
    // the pending invitation closes the list
    expect(items[items.length - 1]!.textContent).toContain('+51 900 *** 104')
  })
  it('a member’s ⋯ opens a bottom sheet: who, Cambiar rol, Quitar del equipo, CANCELAR (W-L132)', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones de Bea Paz' }))
    const sheet = screen.getByRole('dialog', { name: 'Opciones de Bea Paz' })
    expect(sheet.querySelector('[data-grabber]')).toBeTruthy()
    expect(within(sheet).getByText('Bea Paz')).toBeTruthy()
    expect(within(sheet).getByText('Asesor')).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: 'Cambiar rol' })).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: 'Quitar del equipo' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog', { name: 'Opciones de Bea Paz' })).toBeNull()
  })
  it('a request says «Asesor · hace 1 hora» and offers the three answers', async () => {
    renderPage()
    const card = (await screen.findByText('Eva Soto pide unirse')).closest('div[data-request]') as HTMLElement
    expect(card.textContent).toContain('Asesor · hace 1 hora')
    for (const n of ['Sí, es de mi equipo', 'Ahora no', 'No es de aquí']) expect(within(card).getByRole('button', { name: n })).toBeTruthy()
  })
  it('INVITAR opens a bottom sheet: WhatsApp first, then COPIAR ENLACE, and the plan line with the 7 days', async () => {
    renderPage()
    fireEvent.click(await within(screen.getByTestId('title-slot')).findByRole('button', { name: /Invitar/ }))
    const dialog = screen.getByRole('dialog', { name: 'Invitar a tu equipo' })
    expect(dialog.querySelector('[data-grabber]')).toBeTruthy()
    const names = within(dialog).getAllByRole('button').map((b) => b.textContent?.trim()).filter((t) => t === 'Abrir WhatsApp' || t === 'Copiar enlace')
    expect(names).toEqual(['Abrir WhatsApp', 'Copiar enlace'])
    expect(dialog.textContent).toContain('Le guardamos un lugar durante 7 días.')
  })
  it('switch off: the table, as before', async () => {
    pro.on = false
    renderPage()
    expect(await screen.findByRole('table', { name: 'Equipo' })).toBeTruthy()
    expect(screen.getByTestId('team-places')).toBeTruthy()
  })
})
