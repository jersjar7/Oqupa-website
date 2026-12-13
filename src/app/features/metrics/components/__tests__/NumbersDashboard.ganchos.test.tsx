// @vitest-environment jsdom
// AN-05a (platform spec 04 §7): Números → Ganchos, the hooks week by week, so
// Jerson can read four weeks of them before phases 10–12 (OPS-03).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import NumbersDashboard from '../NumbersDashboard'
import type { DashboardSeries, DashboardHooks, HookWeek } from '@/hooks/useDashboardSeries'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})

const zeroShares = { whatsapp: 0, facebook: 0, whatsapp_estado: 0, instagram_story: 0, ficha_qr: 0, share: 0 }

function week(monday: string, to: string, partial: boolean, extra: Partial<HookWeek> = {}): HookWeek {
  return {
    week: monday, to, partial, shares: { ...zeroShares }, sharesTotal: 0,
    reportsSent: 0, reportsOpened: 0, reportOpens: 0, leadsNew: 0, visitsBooked: 0, ...extra,
  }
}

const HOOKS: DashboardHooks = {
  from: '2026-11-23',
  to: '2026-12-11',
  weeks: [
    week('2026-11-23', '2026-11-29', false),
    week('2026-11-30', '2026-12-06', false, { reportsSent: 2, reportOpens: 3, reportsOpened: 1 }),
    week('2026-12-07', '2026-12-11', true, {
      shares: { ...zeroShares, whatsapp: 4, ficha_qr: 1 }, sharesTotal: 5, reportsSent: 1, reportsOpened: 1, reportOpens: 2,
      leadsNew: 6, visitsBooked: 3,
    }),
  ],
  since: {
    shares: { whatsapp: '2026-08-01', facebook: '2026-08-01', whatsapp_estado: null, instagram_story: null, ficha_qr: '2026-12-08', share: '2026-08-01' },
    reportsSent: '2026-12-01',
    reportOpens: '2026-12-02',
    leadsNew: '2026-12-07',
    visitsBooked: '2026-12-07',
  },
  switches: { shareKit: false, ownerReports: true, leads: true, visits: false },
}

function data(hooks?: DashboardHooks | null): DashboardSeries {
  const empty = {}
  return {
    today: '2026-12-12',
    generatedAt: new Date('2026-12-12T09:00:00Z'),
    series: {
      views: empty, verifiedNew: empty, activeListings: empty, spendUSD: empty, accountsNew: empty,
      contactsReal: empty, checkoutsStarted: empty, checkoutsPaid: empty, revenuePEN: empty,
    },
    analytics: null,
    listings: [],
    metaReported: null,
    since: { snapshots: null, contactLog: null, analytics: null },
    ...(hooks === undefined ? {} : { hooks }),
  } as unknown as DashboardSeries
}

const openGanchos = () => fireEvent.click(screen.getByRole('tab', { name: 'Ganchos' }))
const row = (label: string) => screen.getByRole('row', { name: new RegExp(`^${label}`) })
const cells = (label: string) => within(row(label)).getAllByRole('cell').map((c) => c.textContent)

describe('Números — Ganchos', () => {
  beforeEach(() => localStorage.clear())

  it('has its own tab, asks its question, and has no period picker', () => {
    render(<NumbersDashboard data={data(HOOKS)} />)
    openGanchos()
    expect(screen.getByRole('heading', { name: '¿Se usan los ganchos? Semana a semana' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Periodo' })).toBeNull()
  })

  it('one column per week, newest first; the unfinished week says so', () => {
    render(<NumbersDashboard data={data(HOOKS)} />)
    openGanchos()
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers.slice(1)).toEqual(['Esta semana (hasta el 11 dic)', 'Semana del 30 nov', 'Semana del 23 nov'])
  })

  it('every line, newest week first', () => {
    render(<NumbersDashboard data={data(HOOKS)} />)
    openGanchos()
    expect(cells('Llegadas por enlace compartido')).toEqual(['5', '0', '0'])
    expect(cells('WhatsApp')).toEqual(['4', '0', '0'])
    expect(cells('Informes enviados')).toEqual(['1', '2', '—'])
    expect(cells('Informes abiertos')).toEqual(['1', '1', '—'])
    expect(cells('Aperturas de informes')).toEqual(['2', '3', '—'])
    expect(cells('Contactos nuevos')).toEqual(['6', '—', '—'])
    expect(cells('Visitas agendadas')).toEqual(['3', '—', '—'])
  })

  it('a week before a line could count shows "—", not 0; a line with nothing ever is all "—"', () => {
    render(<NumbersDashboard data={data(HOOKS)} />)
    openGanchos()
    expect(cells('Ficha')).toEqual(['1', '—', '—'])
    expect(cells('Estado de WhatsApp')).toEqual(['—', '—', '—'])
  })

  it('"Apagado" beside a switched-off hook — the kit-only destinations, never the whole share line', () => {
    render(<NumbersDashboard data={data(HOOKS)} />)
    openGanchos()
    expect(within(row('Visitas agendadas')).getByText('Apagado')).toBeTruthy()
    expect(within(row('Estado de WhatsApp')).getByText('Apagado')).toBeTruthy()
    expect(within(row('Ficha')).getByText('Apagado')).toBeTruthy()
    expect(within(row('Llegadas por enlace compartido')).queryByText('Apagado')).toBeNull()
    expect(within(row('WhatsApp')).queryByText('Apagado')).toBeNull()
    expect(within(row('Informes enviados')).queryByText('Apagado')).toBeNull()
  })

  it('says in plain words what the share lines count and what they cannot', () => {
    render(<NumbersDashboard data={data(HOOKS)} />)
    openGanchos()
    expect(screen.getByText(/cuentan visitas desde un enlace compartido, no los toques en «Compartir»/)).toBeTruthy()
    expect(screen.getByText(/Facebook incluye Instagram/)).toBeTruthy()
    expect(screen.getByText(/Informes abiertos: cuántos informes distintos se abrieron/)).toBeTruthy()
    expect(screen.getByText(/comparte un listado que no es suyo/)).toBeTruthy()
  })

  it('a document built before the hooks, or a night they failed, says so instead of a table', () => {
    const { unmount } = render(<NumbersDashboard data={data()} />)
    openGanchos()
    expect(screen.getByText('Aún no hay números de ganchos. Aparecen después de la actualización de esta noche.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    unmount()
    render(<NumbersDashboard data={data(null)} />)
    openGanchos()
    expect(screen.getByText('Aún no hay números de ganchos. Aparecen después de la actualización de esta noche.')).toBeTruthy()
  })
})
