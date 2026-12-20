// @vitest-environment jsdom
// VAR-60 (m-w-stats) — the inmobiliaria's Analítica on a phone with the drawn shell.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const pro = vi.hoisted(() => ({ on: true }))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => pro.on }))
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
import { PhoneProSlotProvider } from '@/app/components/shell/phonePro'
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
  pro.on = true
  for (const f of Object.values(svc)) f.mockReset()
  svc.team.mockResolvedValue(TEAM)
  svc.sources.mockResolvedValue({ status: 'ok', kind: 'via', n: 30, parts: { direct: 50, whatsapp: 20 } })
  svc.personal.mockResolvedValue(false)
  svc.members.mockResolvedValue({ ok: false, code: 'x', message: '' })
})
afterEach(cleanup)

function Slot({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  return <><div data-testid="title-slot" ref={setEl} /><PhoneProSlotProvider value={el}>{children}</PhoneProSlotProvider></>
}
const show = () => render(<MemoryRouter><Slot><AnaliticaNegocioPage inmId="inmA" inmName="Sol del Norte" role="admin" /></Slot></MemoryRouter>)

describe('m-w-stats — Analítica with the phone shell', () => {
  it('the period is one choice in the title row; the three buttons are gone', async () => {
    show()
    await screen.findByRole('tab', { name: 'Equipo' })
    const slot = screen.getByTestId('title-slot')
    const select = within(slot).getByRole('combobox', { name: 'Periodo' }) as HTMLSelectElement
    expect(select.value).toBe('30')
    expect(screen.queryByRole('group', { name: 'Periodo' })).toBeNull()
    fireEvent.change(select, { target: { value: '7' } })
    expect(select.value).toBe('7')
  })
  it('four numbers as percents, no «veces»', async () => {
    show()
    await screen.findByRole('tab', { name: 'Equipo' })
    expect(screen.getByTestId('numbers-totals').textContent).not.toContain('veces')
  })
  it('switch off: the three buttons, as before', async () => {
    pro.on = false
    show()
    await screen.findByRole('tab', { name: 'Equipo' })
    expect(screen.getByRole('group', { name: 'Periodo' })).toBeTruthy()
    expect(within(screen.getByTestId('title-slot')).queryByRole('combobox')).toBeNull()
  })
})
