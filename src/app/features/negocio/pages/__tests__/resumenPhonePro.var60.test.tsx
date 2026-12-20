// @vitest-environment jsdom
// VAR-60 (m-w-resumen) — Resumen on a phone with the drawn shell: the four numbers with their
// percent, the things to check in one card, and no weekly chart (it is not drawn).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Row } from '../../services/negocioService'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'

const pro = vi.hoisted(() => ({ on: true }))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => pro.on }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { meta.current = m } }))
const meta = vi.hoisted(() => ({ current: null as null | { title: string; subtitle?: string } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { name: 'Carla Zapata' }, firebaseUser: { uid: 'carla' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))

const svc = vi.hoisted(() => ({ list: vi.fn(), rows: vi.fn(), numbers: vi.fn(), assign: vi.fn(), team: vi.fn(), keys: 0 }))
vi.mock('../../services/negocioService', async (orig) => ({
  ...(await orig<typeof import('../../services/negocioService')>()),
  listCompanyListings: (...a: unknown[]) => svc.list(...a),
  loadRows: (...a: unknown[]) => svc.rows(...a),
  readTeamNumbers: (...a: unknown[]) => svc.numbers(...a),
  assignAsesor: (...a: unknown[]) => svc.assign(...a),
  newIdempotencyKey: () => `key-${++svc.keys}`,
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: (...a: unknown[]) => svc.team(...a),
}))

import ResumenPage from '../ResumenPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }


const row = (id: string, over: Partial<Row> = {}): Row => ({
  id, status: 'active', asesorUid: null, price: null, operationType: 'venta', propertyType: 'casa', rentalDurationType: null,
  district: 'Castilla', urbanizacion: null, photoKey: null, boosted: false, aTuCargo: false, numbers: null, ...over,
})
const ROWS: Row[] = [row('L1', { asesorUid: 'lucia' }), row('L2', { asesorUid: 'diego' }), row('L3', { status: 'deactivated' }), row('L4')]

const team = (): Team => ({
  name: 'Sol del Norte', me: { uid: 'carla', titular: true },
  places: { plan: 'negocio', seats: 5, used: 3, held: 1, free: 1 }, canInvite: true, canInviteNonAttendingAdmin: true,
  members: [
    { uid: 'carla', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: true },
    { uid: 'lucia', name: 'Lucía Ramos', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false },
    { uid: 'diego', name: 'Diego Paz', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false },
    { uid: 'ines', name: 'Inés Soto', photoKey: null, role: 'admin', attends: false, titular: false, defaultAssignee: false },
  ],
  invitations: [{ inviteId: 'i1', maskedPhone: '+51 900 *** 103', role: 'asesor', attends: true, expiresAt: null, invitedBy: 'Carla' }],
  requests: [],
})

beforeEach(() => {
  for (const f of [svc.list, svc.rows, svc.numbers, svc.team]) f.mockReset()
  svc.list.mockResolvedValue({ ok: true, truncated: false, listings: ROWS.map((r) => ({ id: r.id, status: r.status, aTuCargo: false })) })
  svc.rows.mockImplementation(async () => ROWS)
  svc.team.mockResolvedValue({ ok: true, team: team() })
})
afterEach(cleanup)

const NUMBERS = {
  inmId: 'inmA', today: '2026-12-07', dataTo: '2026-12-06', countingSince: { counts: '2026-01-01', whatsapp: '2026-01-01' }, activeListings: 3,
  period30: { from: '2026-11-07', to: '2026-12-06', totals: { shown: 6200, seen: 420, saved: 58, whatsapp: 31 }, previous: { shown: 5536, seen: 359, saved: 52, whatsapp: 28 } },
  series: { start: '2026-10-12', shown: Array.from({ length: 56 }, () => 10), seen: Array.from({ length: 56 }, () => 1) },
}
beforeEach(() => { pro.on = true; svc.numbers.mockResolvedValue(NUMBERS) })

const go = () => render(<MemoryRouter><ResumenPage inmId="inmA" inmName="Sol del Norte" /></MemoryRouter>)

describe('m-w-resumen — Resumen with the phone shell', () => {
  it('four cards with the change as a percent, no weekly chart', async () => {
    go()
    await waitFor(() => expect(screen.getByTestId('numbers-totals')).toBeTruthy())
    const t = screen.getByTestId('numbers-totals')
    expect(within(t).getAllByText('+12% vs. mes anterior').length).toBeGreaterThan(0)
    expect(t.textContent).not.toContain('veces')
    expect(screen.queryByTestId('resumen-weeks')).toBeNull()
  })
  it('the things to check are one card with a row each, never a third «sin asesor»', async () => {
    go()
    const things = await screen.findByTestId('resumen-things')
    expect(within(things).getAllByRole('link')).toHaveLength(2)
    expect(within(things).getByText('3 propiedades disponibles')).toBeTruthy()
    expect(within(things).getByText('1 pausada')).toBeTruthy()
    expect(within(things).getByText('3 asesores')).toBeTruthy()
    expect(things.textContent).not.toContain('sin asesor')
  })
  it('switch off: the weekly chart and three things, as before', async () => {
    pro.on = false
    go()
    await waitFor(() => expect(screen.getByTestId('resumen-weeks')).toBeTruthy())
    expect(within(await screen.findByTestId('resumen-things')).getAllByRole('link')).toHaveLength(3)
  })
})
