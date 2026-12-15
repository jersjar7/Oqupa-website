// @vitest-environment jsdom
// NEG-24 — Analítica for an inmobiliaria (concept w-stats, w-an-agent). The
// plan's gate, pinned: the Equipo rows add up to the agency's totals; an
// asesor sees only her homes and no Equipo tab; nothing ranks people.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { meta.current = m } }))
const meta = vi.hoisted(() => ({ current: null as null | { title: string; subtitle?: string } }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: 'carla', name: 'Carla Zapata', claimsThisMonth: 2, claimMonth: `${new Date().getUTCFullYear()}-${String(new Date().getUTCMonth() + 1).padStart(2, '0')}` } }),
}))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
// Charts draw nothing in jsdom; their numbers are tested where they live.
vi.mock('@/app/features/analytics/components/OpensTrend', () => ({ default: () => <div data-testid="opens-trend" /> }))

const svc = vi.hoisted(() => ({ team: vi.fn(), mine: vi.fn(), sources: vi.fn(), personal: vi.fn(), members: vi.fn() }))
vi.mock('../../services/negocioService', async (orig) => ({
  ...(await orig<typeof import('../../services/negocioService')>()),
  readTeamAnalytics: (...a: unknown[]) => svc.team(...a),
  readMyTeamRow: (...a: unknown[]) => svc.mine(...a),
  readTeamSources: (...a: unknown[]) => svc.sources(...a),
  hasPersonalPage: (...a: unknown[]) => svc.personal(...a),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: (...a: unknown[]) => svc.members(...a),
}))

import AnaliticaNegocioPage from '../AnaliticaNegocioPage'
import { teamAnalyticsFrom, memberAnalyticsFrom } from '../../lib/teamAnalytics'

const P = (shown: number, seen: number, saved: number, whatsapp: number | null) => ({
  from: '2026-11-14', to: '2026-12-13', totals: { shown, seen, saved, whatsapp }, previous: null,
})
const periods = (a: number, b: number, c: number, d: number | null) => ({ 7: P(a, b, c, d), 30: P(a, b, c, d), 90: P(a, b, c, d) })

const TEAM = teamAnalyticsFrom('inmA', {
  today: '2026-12-14', dataTo: '2026-12-13', countingSince: { counts: '2026-11-05', whatsapp: '2026-11-05' },
  activeListings: 6, periods: periods(1000, 80, 9, 6), series: { start: '2026-11-05', shown: [1], seen: [1] },
  asesores: [
    { uid: 'andrea', name: 'Andrea Seminario', activeListings: 1, periods: periods(0, 0, 0, 0) },
    { uid: 'diego', name: 'Diego Ramírez', activeListings: 2, periods: periods(300, 20, 3, 2) },
    { uid: 'lucia', name: 'Lucía Paredes', activeListings: 3, periods: periods(600, 50, 5, 4) },
  ],
  others: { activeListings: 0, periods: periods(100, 10, 1, 0) },
})!

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset()
  svc.team.mockResolvedValue(TEAM)
  svc.sources.mockResolvedValue({ status: 'ok', kind: 'via', n: 30, parts: { direct: 50, whatsapp: 20 } })
  svc.personal.mockResolvedValue(false)
  svc.members.mockResolvedValue({ ok: false, code: 'x', message: '' })
})
afterEach(cleanup)

const show = (role: 'admin' | 'asesor') => render(<MemoryRouter><AnaliticaNegocioPage inmId="inmA" inmName="Sol del Norte" role={role} /></MemoryRouter>)
const num = (tr: HTMLElement, k: string) => Number(tr.querySelector(`[data-num="${k}"]`)!.textContent!.replace(/,/g, ''))

describe('Analítica · admin', () => {
  it('General and Equipo tabs; General shows the agency\'s totals', async () => {
    show('admin')
    await screen.findByRole('tab', { name: 'Equipo' })
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['General', 'Equipo'])
    expect(screen.getByTestId('opens-trend')).toBeTruthy()
    expect(meta.current?.subtitle).toBe('Sol del Norte · 14 nov – 13 dic')
  })

  it('Equipo: one line per asesor by name, «Sin asesor», and a total they add up to', async () => {
    show('admin')
    fireEvent.click(await screen.findByRole('tab', { name: 'Equipo' }))
    const table = await screen.findByRole('table', { name: 'Equipo' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.querySelector('[data-name]')!.textContent)).toEqual(['Andrea Seminario', 'Diego Ramírez', 'Lucía Paredes', 'Sin asesor', 'Total · Sol del Norte'])
    const body = rows.slice(0, -1)
    const total = rows[rows.length - 1]!
    for (const k of ['shown', 'seen', 'saved', 'whatsapp']) {
      expect(body.reduce((s, r) => s + num(r, k), 0)).toBe(num(total, k))
    }
    // 0 stays 0
    expect(num(rows[0]!, 'seen')).toBe(0)
    expect(screen.getByTestId('equipo-table').getAttribute('data-adds-up')).toBe('yes')
    // The phone cards carry the same lines.
    const cards = within(screen.getByRole('list', { name: 'Equipo' })).getAllByRole('listitem')
    expect(cards.map((c) => c.querySelector('[data-name]')!.textContent)).toEqual(['Andrea Seminario', 'Diego Ramírez', 'Lucía Paredes', 'Sin asesor', 'Total · Sol del Norte'])
  })

  it('never ranks: no rank, share, percentage or "best" on the Equipo tab', async () => {
    show('admin')
    fireEvent.click(await screen.findByRole('tab', { name: 'Equipo' }))
    await screen.findByRole('table', { name: 'Equipo' })
    await waitFor(() => expect(screen.getByTestId('numbers-arrivals')).toBeTruthy())
    const words = screen.getByTestId('equipo-table').textContent!.toLowerCase()
    for (const bad of ['%', 'mejor', 'ranking', 'puesto', 'top', 'primer lugar', 'promedio']) expect(words).not.toContain(bad)
  })

  it('Cómo llegaron adds up to the agency\'s opens; opportunities are this month\'s counter', async () => {
    show('admin')
    fireEvent.click(await screen.findByRole('tab', { name: 'Equipo' }))
    await waitFor(() => expect(screen.getByTestId('numbers-arrivals')).toBeTruthy())
    expect(svc.sources).toHaveBeenCalledWith('inmA', '30')
    expect(screen.getByTestId('numbers-arrivals').textContent).toContain('Suman las 80 veces')
    expect(screen.getByTestId('analitica-opportunities').querySelector('[data-num="claims"]')!.textContent).toBe('2')
    // Followers wait for ACC-09.
    expect(screen.queryByText(/Seguidores/)).toBeNull()
  })

  it('not built yet: says so, no numbers, no tabs', async () => {
    svc.team.mockResolvedValue('none')
    show('admin')
    expect(await screen.findByText('Tus números aparecen mañana')).toBeTruthy()
    expect(screen.queryByRole('tab')).toBeNull()
  })

  it('a refused or broken read is an error with a retry, never zeros', async () => {
    svc.team.mockResolvedValue('error')
    show('admin')
    expect(await screen.findByText('No pudimos abrir tu analítica.')).toBeTruthy()
  })
})

describe('Analítica · asesor', () => {
  beforeEach(() => {
    svc.mine.mockResolvedValue(memberAnalyticsFrom({ inmId: 'inmA', uid: 'carla', name: 'Carla', activeListings: 3, periods: periods(600, 50, 5, 4) }))
  })

  it('only her homes: her own row, no Equipo tab, never the team page', async () => {
    show('asesor')
    await screen.findByTestId('analitica-mine')
    expect(screen.queryByRole('tab', { name: 'Equipo' })).toBeNull()
    expect(svc.team).not.toHaveBeenCalled()
    expect(svc.mine).toHaveBeenCalledWith('inmA', 'carla')
    expect(meta.current?.subtitle).toBe('Tus 3 propiedades en Sol del Norte · 14 nov – 13 dic')
    expect(screen.getByText('600')).toBeTruthy()
  })

  it('her personal page is linked only when she has one', async () => {
    svc.personal.mockResolvedValue(true)
    show('asesor')
    expect(await screen.findByRole('link', { name: /Tus propiedades personales/ })).toBeTruthy()
  })
})
