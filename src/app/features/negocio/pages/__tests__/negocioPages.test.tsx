// @vitest-environment jsdom
// NEG-20 — the business Resumen and Propiedades (concept w-resumen, w-props,
// w-x-rowmenu, w-x-assign). The plan's gate, pinned: «Asignar asesor» from
// the row menu sends the right command for each listing, and the Resumen's
// totals equal the sum of Propiedades' rows for the same 30 days.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Row } from '../../services/negocioService'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'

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

vi.mock('../../services/firstSteps', () => ({ readFirstStepFlags: async () => ({ cover: false, groups: false, slug: 'sol-del-norte' }) }))

import PropiedadesPage from '../PropiedadesPage'
import ResumenPage from '../ResumenPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const P = (shown: number, seen: number, saved: number, whatsapp: number | null) =>
  ({ from: '2026-11-14', to: '2026-12-13', totals: { shown, seen, saved, whatsapp }, previous: null })

const row = (id: string, over: Partial<Row> = {}): Row => ({
  id, status: 'active', asesorUid: null, price: { amount: 96000, currency: 'USD' }, operationType: 'venta',
  propertyType: 'casa', rentalDurationType: null, district: 'Castilla', urbanizacion: null, photoKey: null,
  boosted: false, aTuCargo: false, numbers: P(0, 0, 0, 0), ...over,
})

const ROWS: Row[] = [
  row('L1', { asesorUid: 'lucia', numbers: P(690, 52, 4, 4) }),
  row('L2', { asesorUid: 'diego', district: 'Piura', propertyType: 'departamento', numbers: P(330, 24, 1, 2) }),
  row('L3', { status: 'deactivated', numbers: P(0, 0, 0, 0) }),
  row('L4', { status: 'sold', asesorUid: 'carla', numbers: P(260, 17, 0, 1), aTuCargo: true }),
  row('L5', { numbers: null }), // published today: no record yet
]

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
  svc.keys = 0
  for (const f of [svc.list, svc.rows, svc.numbers, svc.assign, svc.team]) f.mockReset()
  svc.list.mockResolvedValue({ ok: true, truncated: false, listings: ROWS.map((r) => ({ id: r.id, status: r.status, aTuCargo: r.aTuCargo })) })
  svc.rows.mockImplementation(async (listed: Array<{ id: string }>) => ROWS.filter((r) => listed.some((l) => l.id === r.id)))
  svc.team.mockResolvedValue({ ok: true, team: team() })
  svc.assign.mockResolvedValue({ ok: true })
})
afterEach(cleanup)

const renderProps = (role: 'admin' | 'asesor' = 'admin') => render(
  <MemoryRouter><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role={role} /></MemoryRouter>,
)
const table = () => screen.getByRole('table', { name: 'Propiedades' })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const numbersOf = (tr: HTMLElement) => ['shown', 'seen', 'whatsapp'].map((k) => tr.querySelector(`[data-num="${k}"]`)!.textContent)

describe('Propiedades', () => {
  it('every listing with its 30 days; 0 stays 0; no record is «—», never 0', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(5))
    expect(numbersOf(bodyRows()[0]!)).toEqual(['690', '52', '4'])
    expect(numbersOf(bodyRows()[2]!)).toEqual(['0', '0', '0'])
    expect(numbersOf(bodyRows()[4]!)).toEqual(['—', '—', '—'])
    expect(screen.getByText(/aparecen el día después de publicarla/)).toBeTruthy()
    expect(meta.current?.title).toBe('Propiedades')
  })

  it('NEG-17: opened from Equipo\'s «Sus propiedades», only that person\'s listings', async () => {
    render(<MemoryRouter initialEntries={['/app/listings?asesor=lucia']}><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role="admin" /></MemoryRouter>)
    await waitFor(() => expect(bodyRows()).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Asesor: Lucía' })).toBeTruthy()
  })

  it('NEG-17: a malformed ?asesor= is ignored', async () => {
    render(<MemoryRouter initialEntries={['/app/listings?asesor=../x']}><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role="admin" /></MemoryRouter>)
    await waitFor(() => expect(bodyRows()).toHaveLength(5))
  })

  it('the status words and filters say Disponible, never Activo', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(5))
    expect(table().textContent).toContain('Disponible')
    expect(table().textContent).toContain('Pausada')
    expect(table().textContent).toContain('Vendida')
    expect(document.body.textContent).not.toMatch(/Activ[oa]/)
    fireEvent.click(screen.getByRole('button', { name: /Pausados 1/ }))
    expect(bodyRows()).toHaveLength(1)
  })

  it('«Asignar asesor» from the row menu: one listing, the seated member picked, Lucía-style button', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(5))
    // Assign two listings, one after the other, from their row menus (the gate).
    for (const [i, id] of [[2, 'L3'], [4, 'L5']] as const) {
      fireEvent.click(within(bodyRows()[i]!).getByRole('button', { name: /^Opciones de/ }))
      fireEvent.click(screen.getByRole('menuitem', { name: 'Asignar asesor' }))
      const dialog = screen.getByRole('dialog', { name: '¿Quién atiende esta propiedad?' })
      expect(within(dialog).getByText('Le llegan los mensajes de WhatsApp.')).toBeTruthy()
      // Only members who attend; by name; Inés (does not attend) is not offered.
      const names = within(dialog).getAllByRole('radio').map((r) => r.textContent)
      expect(names.map((n) => n?.split(/\d/)[0])).toEqual(['Carla Zapata', 'Diego Paz', 'Lucía Ramos'])
      fireEvent.click(within(dialog).getByRole('radio', { name: /Lucía Ramos/ }))
      fireEvent.click(within(dialog).getByRole('button', { name: 'Asignar a Lucía' }))
      await waitFor(() => expect(svc.assign).toHaveBeenLastCalledWith('inmA', id, 'lucia', expect.any(String)))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    expect(svc.assign).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Asignada a Lucía')).toBeTruthy()
  })

  it('ticked rows, «Asignar asesor» from the bar: one command per listing, skipping the ones she already has', async () => {
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(5))
    fireEvent.click(within(bodyRows()[0]!).getByRole('checkbox')) // L1 — already Lucía's
    fireEvent.click(within(bodyRows()[2]!).getByRole('checkbox'))
    fireEvent.click(within(bodyRows()[4]!).getByRole('checkbox'))
    const bar = screen.getByTestId('props-bulk')
    expect(bar.textContent).toContain('3 seleccionadas')
    fireEvent.click(within(bar).getByRole('button', { name: /Asignar asesor/ }))
    const dialog = screen.getByRole('dialog', { name: '¿Quién atiende estas 3?' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Lucía Ramos/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Asignar a Lucía' }))
    await waitFor(() => expect(screen.getByText('3 asignadas a Lucía')).toBeTruthy())
    expect(svc.assign.mock.calls.map((c) => c[1])).toEqual(['L3', 'L5'])
  })

  it('a refusal is said in the window, in the server\'s words; a lost answer is retried with the same key', async () => {
    svc.assign.mockResolvedValueOnce({ ok: false, thrown: true, code: 'error', reason: null, message: 'x', extra: {} })
    svc.assign.mockResolvedValueOnce({ ok: false, thrown: false, code: 'invalid', reason: null, message: 'Esa persona aún no tiene un WhatsApp para atender compradores.', extra: {} })
    renderProps()
    await waitFor(() => expect(bodyRows()).toHaveLength(5))
    fireEvent.click(within(bodyRows()[2]!).getByRole('button', { name: /^Opciones de/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Asignar asesor' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: /Diego Paz/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Asignar a Diego' }))
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toBe('No pudimos completar esto. Vuelve a intentarlo.'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Asignar a Diego' }))
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toBe('Esa persona aún no tiene un WhatsApp para atender compradores.'))
    expect(svc.assign.mock.calls[0]![3]).toBe(svc.assign.mock.calls[1]![3])
  })

  it('an asesor sees the ones in her charge, and assigns nothing', async () => {
    renderProps('asesor')
    await waitFor(() => expect(bodyRows()).toHaveLength(1))
    expect(svc.team).not.toHaveBeenCalled()
    expect(screen.queryByRole('checkbox')).toBeNull()
    fireEvent.click(within(bodyRows()[0]!).getByRole('button', { name: /^Opciones de/ }))
    expect(screen.queryByRole('menuitem', { name: 'Asignar asesor' })).toBeNull()
    expect(screen.getByRole('menuitem', { name: 'Abrir en Oqupa' })).toBeTruthy()
  })

  it('a failed list says so, with Reintentar — never an empty inmobiliaria', async () => {
    svc.list.mockResolvedValueOnce({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    renderProps()
    await waitFor(() => expect(screen.getByText('No pudimos completar esto. Vuelve a intentarlo.')).toBeTruthy())
    expect(screen.queryByText(/aún no tiene propiedades/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(bodyRows()).toHaveLength(5))
  })
})

describe('Resumen', () => {
  // The team page the server built for the same days: the sum of the listings' records.
  const sum = ROWS.reduce((t, r) => (r.numbers
    ? { shown: t.shown + r.numbers.totals.shown, seen: t.seen + r.numbers.totals.seen, saved: t.saved + r.numbers.totals.saved, whatsapp: t.whatsapp + (r.numbers.totals.whatsapp ?? 0) }
    : t), { shown: 0, seen: 0, saved: 0, whatsapp: 0 })
  const numbers = (over: Record<string, unknown> = {}) => ({
    inmId: 'inmA', today: '2026-12-14', dataTo: '2026-12-13', activeListings: 3,
    countingSince: { counts: '2026-11-05', whatsapp: '2026-11-05' },
    period30: { from: '2026-11-14', to: '2026-12-13', totals: sum, previous: { shown: 1000, seen: 100, saved: 5, whatsapp: 7 } },
    series: { start: '2026-11-30', shown: Array(14).fill(0), seen: [1, 2, 3, 4, 5, 6, 7, 0, 0, 0, 0, 0, 0, 0] },
    ...over,
  })
  const renderResumen = () => render(<MemoryRouter><ResumenPage inmId="inmA" inmName="Sol del Norte" /></MemoryRouter>)

  it('the 30 days equal the sum of Propiedades\' rows (the plan\'s gate)', async () => {
    svc.numbers.mockResolvedValue(numbers())
    renderResumen()
    const totals = await screen.findByTestId('numbers-totals')
    const value = (label: string) => within(totals).getByText(label).closest('li')!.querySelector('[data-value]')!.textContent
    expect(value('Se mostraron')).toBe((690 + 330 + 260).toLocaleString('en-US'))
    expect(value('Las abrieron')).toBe(String(52 + 24 + 17))
    expect(value('Las guardaron')).toBe('5')
    expect(value('Tocaron WhatsApp')).toBe('7')
    expect(within(totals).getByText('Igual que el mes anterior')).toBeTruthy() // WhatsApp 7 vs 7
    expect(meta.current?.subtitle).toBe('Sol del Norte · últimos 30 días')
    expect(meta.current?.title).toMatch(/^Buen(os días|as tardes|as noches), Carla$/)
  })

  it('opens per week: whole weeks only, a week with none stays 0', async () => {
    svc.numbers.mockResolvedValue(numbers())
    renderResumen()
    const weeks = await screen.findByTestId('resumen-weeks')
    expect(weeks.textContent).toContain('últimas 2 semanas · todas las propiedades')
    const bars = [...weeks.querySelectorAll('li[aria-label]')].map((li) => li.getAttribute('aria-label'))
    expect(bars).toEqual(['30 nov · 28 veces', '7 dic · 0 veces'])
  })

  it('three things to check, each counted now and linked to where it is fixed', async () => {
    svc.numbers.mockResolvedValue(numbers())
    renderResumen()
    const things = await screen.findByTestId('resumen-things')
    const links = within(things).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual([
      '3 propiedades disponibles1 pausada',
      '3 asesores1 invitación · 0 piden unirse',
      '1 sin asesorSus compradores no tienen a quién escribir',
    ])
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/app/listings', '/app/inmobiliaria/equipo', '/app/listings'])
  })

  it('no numbers yet (NEG-28, F74): «Oqupa Negocio está activo» with the first steps and when the numbers come; a refused read is an error, never zeros', async () => {
    svc.numbers.mockResolvedValueOnce('none')
    renderResumen()
    expect(await screen.findByText('Primeros pasos')).toBeTruthy()
    expect(screen.getByText(/Desde mañana: cuántas veces se mostraron/)).toBeTruthy()
    expect(meta.current).toEqual({ title: 'Oqupa Negocio está activo', subtitle: 'Sol del Norte · 5 lugares · 3 en uso' })
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
    cleanup()
    svc.numbers.mockResolvedValueOnce('error')
    renderResumen()
    expect(await screen.findByText('No pudimos cargar tus números.')).toBeTruthy()
  })

  it('no ranking words anywhere', async () => {
    svc.numbers.mockResolvedValue(numbers())
    renderResumen()
    await screen.findByTestId('resumen-things')
    expect(document.body.textContent).not.toMatch(/mejor|ranking|puesto|top /i)
  })
})
