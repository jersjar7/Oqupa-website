// @vitest-environment jsdom
// PRO-15 (F59 w-team-solo, F60 w-team-request-gratis) — Equipo of a Gratis
// inmobiliaria while `webNegocioFree` is on: with only her, no INVITAR and a plan
// card with the price and ACTIVAR NEGOCIO; with a request and no place, ACTIVAR
// NEGOCIO, CEDERLE MI LUGAR or No es de aquí — never a «Sí». Negocio's own
// Equipo (and everything with the switch off) is unchanged.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Team } from '@/app/features/inmobiliaria/services/membershipService'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean | 'loading'>, meta: null as null | { title: string; subtitle?: string } }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => ({ usdToPen: 3.75, rateDate: '2026-12-22' }) }))
vi.mock('@/app/features/negocio/negocioSwitches', () => ({ useNegocioPages: () => ({ status: 'off' }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'raul' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
const neg = vi.hoisted(() => ({ list: vi.fn(), rows: vi.fn() }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({
  listCompanyListings: (...a: unknown[]) => neg.list(...a),
  loadRows: (...a: unknown[]) => neg.rows(...a),
}))
const svc = vi.hoisted(() => ({ mine: vi.fn(), team: vi.fn(), decide: vi.fn(), cede: vi.fn(), keys: 0 }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readMine: (...a: unknown[]) => svc.mine(...a),
  readTeam: (...a: unknown[]) => svc.team(...a),
  decide: (...a: unknown[]) => svc.decide(...a),
  cedePlaceTo: (...a: unknown[]) => svc.cede(...a),
  newIdempotencyKey: () => `key-000000000000000${++svc.keys}`,
}))

import EquipoInmobiliariaPage from '@/app/features/inmobiliaria/pages/EquipoInmobiliariaPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const ON = { commandGateway: true, inmobiliarias: true, membershipJoin: true, webNegocioFree: true, negocioBilling: true, cedePlace: true }
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.now()
const raul = { uid: 'raul', name: 'Raúl Chiroque', photoKey: null, role: 'admin' as const, attends: true, titular: true, defaultAssignee: true, since: Date.parse('2019-03-01T12:00:00Z') }
const gratis = (over: Partial<Team> = {}): Team => ({
  name: 'Tangarará', me: { uid: 'raul', titular: true }, places: { plan: 'gratis', seats: 1, used: 1, held: 0, free: 0 },
  canInvite: false, canInviteNonAttendingAdmin: false, members: [raul], invitations: [], requests: [], ...over,
})
const request = { uid: 'pedro', name: 'Pedro Ruiz', photoKey: null, requestedAt: NOW - 60 * 60 * 1000, expiresAt: NOW + 2 * DAY, laterBy: null }

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/inmobiliaria/equipo']}>
    <Routes><Route path="/app/inmobiliaria/equipo" element={<EquipoInmobiliariaPage />} /><Route path="/app/profile" element={<div>PERFIL</div>} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  state.switches = { ...ON }
  for (const f of [svc.mine, svc.team, svc.decide, svc.cede, neg.list, neg.rows]) f.mockReset()
  svc.mine.mockResolvedValue({ ok: true, mine: { member: { inmId: 'inmA', name: 'Tangarará', admin: true, attends: true, titular: true }, request: null } })
  svc.team.mockResolvedValue({ ok: true, team: gratis() })
  svc.decide.mockResolvedValue({ ok: true })
  svc.cede.mockResolvedValue({ ok: true })
  neg.list.mockResolvedValue({ ok: true, listings: [], truncated: false })
  neg.rows.mockResolvedValue([])
})
afterEach(cleanup)

describe('Equipo with only you (F59)', () => {
  it('says the plan has one place, the price, and offers ACTIVAR NEGOCIO; no INVITAR', async () => {
    renderPage()
    await screen.findByText('Tu plan tiene 1 lugar y lo usas tú')
    expect(state.meta?.subtitle).toBe('1 persona')
    expect(screen.getByText(/Para sumar asesores, Tangarará necesita Oqupa Negocio: US\$ 9\.99 \(aprox\. S\/\. 37\.50\) al mes con 1 asesor y US\$ 2\.99 por cada asesor más\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Activar Negocio' }).getAttribute('href')).toBe('/negocio/activar')
    expect(screen.queryByRole('button', { name: /invitar/i })).toBeNull()
    expect(screen.getAllByText(/Raúl Chiroque/).length).toBeGreaterThan(0)
  })
  it('billing off: the plan is said, no price, no button', async () => {
    state.switches = { ...ON, negocioBilling: false }
    renderPage()
    await screen.findByText('Tu plan tiene 1 lugar y lo usas tú')
    expect(screen.getByText('Para sumar asesores, Tangarará necesita Oqupa Negocio.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Activar Negocio' })).toBeNull()
  })
  it('switch off: Equipo exactly as before (INVITAR, the old no-place line)', async () => {
    state.switches = { ...ON, webNegocioFree: false }
    renderPage()
    await screen.findByText('Para sumar asesores, Tangarará necesita Negocio.')
    expect(screen.getByRole('button', { name: /invitar/i })).toBeTruthy()
    expect(screen.queryByText('Tu plan tiene 1 lugar y lo usas tú')).toBeNull()
  })
  it('a Negocio inmobiliaria is not shown the Gratis Equipo', async () => {
    svc.team.mockResolvedValue({ ok: true, team: gratis({ places: { plan: 'negocio', seats: 3, used: 1, held: 0, free: 2 }, canInvite: true }) })
    renderPage()
    await screen.findByRole('button', { name: /invitar/i })
    expect(screen.queryByTestId('gratis-plan-card')).toBeNull()
  })
})

describe('A request with no free place (F60)', () => {
  beforeEach(() => { svc.team.mockResolvedValue({ ok: true, team: gratis({ requests: [request] }) }) })

  it('the card, its three answers, no «Sí» and no «Ahora no»', async () => {
    renderPage()
    await screen.findByText('Pedro Ruiz pide unirse')
    expect(state.meta?.subtitle).toBe('1 persona · 1 pide unirse')
    expect(screen.getByText('Asesor · identidad confirmada · hace 1 hora')).toBeTruthy()
    expect(screen.getByText('Para sumar asesores, Tangarará necesita Negocio. Hoy tiene 1 lugar y lo usas tú. También puedes cederle tu lugar.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Activar Negocio' }).getAttribute('href')).toBe('/negocio/activar')
    expect(screen.getByRole('button', { name: 'Cederle mi lugar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'No es de aquí' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /sí, es de mi equipo/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /ahora no/i })).toBeNull()
    expect(screen.queryByTestId('gratis-plan-card')).toBeNull()
  })
  it('says when it closes if she does not choose', async () => {
    renderPage()
    await screen.findByText('Pedro Ruiz pide unirse')
    expect(screen.getByText(/^Si no eliges, su pedido se cierra el \d+ de \w+\.$/)).toBeTruthy()
  })
  it('CEDERLE MI LUGAR gives her place to the asker and reads the team again', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Cederle mi lugar' }))
    await waitFor(() => expect(svc.cede).toHaveBeenCalledWith('inmA', 'pedro', expect.any(String)))
    await waitFor(() => expect(svc.team.mock.calls.length).toBeGreaterThan(1))
  })
  it('No es de aquí declines', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'No es de aquí' }))
    await waitFor(() => expect(svc.decide).toHaveBeenCalledWith('inmA', 'pedro', 'no', expect.any(String)))
  })
  it('a refused cession shows the server\'s words on the card', async () => {
    svc.cede.mockResolvedValue({ ok: false, thrown: false, code: 'refused', reason: null, message: 'Ya no hay un pedido abierto.', extra: {} })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Cederle mi lugar' }))
    expect(await screen.findByText('Ya no hay un pedido abierto.')).toBeTruthy()
  })
  it('without the cession switch, or when she does not hold the place, no CEDERLE and no «cederle tu lugar»', async () => {
    state.switches = { ...ON, cedePlace: false }
    renderPage()
    await screen.findByText('Pedro Ruiz pide unirse')
    expect(screen.queryByRole('button', { name: 'Cederle mi lugar' })).toBeNull()
    expect(screen.getByText('Para sumar asesores, Tangarará necesita Negocio. Hoy tiene 1 lugar.')).toBeTruthy()
  })
  it('several requests: each has its card', async () => {
    svc.team.mockResolvedValue({ ok: true, team: gratis({ requests: [request, { ...request, uid: 'ana', name: 'Ana Paz' }] }) })
    renderPage()
    await screen.findByText('Ana Paz pide unirse')
    expect(screen.getAllByRole('button', { name: 'No es de aquí' })).toHaveLength(2)
    expect(state.meta?.subtitle).toBe('1 persona · 2 piden unirse')
  })
})
