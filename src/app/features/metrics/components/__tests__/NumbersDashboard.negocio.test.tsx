// @vitest-environment jsdom
// AN-05 (platform spec 03 §11): Números → Negocio, the team's view of inmobiliarias, places, US$ money, la asistente,
// leads, visits and AI connections. Team accounts are already left out by the nightly build (ADR-050).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import NumbersDashboard from '../NumbersDashboard'
import type { DashboardSeries, NegocioNumbers } from '@/hooks/useDashboardSeries'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})

const NEGOCIO: NegocioNumbers = {
  today: '2026-12-23',
  inmobiliarias: { open: 2, withPlan: 1, pastDue: 0, ended: 1 },
  seats: { paid: 3, used: 2, asistente: 1, asesores: 2 },
  aiConnections: {
    total: 3, active: 1, usedLastWeek: 1,
    byStatus: { active: 1, paused: 1, revoked: 1 },
    byProvider: { claude: 1, chatgpt: 1, other: 0 },
  },
  months: [
    { month: '2026-11', negocioUSD: 0, destacarUSD: 0, refundsUSD: 0, netUSD: 0, invoices: 0 },
    { month: '2026-12', negocioUSD: 122.5, destacarUSD: 4.99, refundsUSD: 49, netUSD: 78.49, invoices: 3 },
  ],
  asistenteMonths: [{ month: '2026-12', messages: 150, asesores: 2 }],
  series: {
    inmobiliariasNew: { '2026-12-09': 1, '2026-12-11': 1 },
    plans: { '2026-12-14': 1, '2026-12-23': 1 },
    seatsPaid: { '2026-12-14': 2, '2026-12-23': 3 },
    seatsUsed: { '2026-12-14': 2, '2026-12-23': 2 },
    asistenteSeats: {},
    aiConnectionsActive: {},
    aiConnectionsNew: {},
    revenueNegocioUSD: { '2026-12-10': 49, '2026-12-12': 49, '2026-12-15': 24.5 },
    refundsNegocioUSD: { '2026-12-14': 49 },
    invoicesPaid: {},
    revenueDestacarUSD: { '2026-12-12': 4.99 },
    refundsDestacarUSD: {},
    asistenteTurns: { '2026-12-22': 40 },
    asistenteCostUSD: { '2026-12-22': 0.13 },
    asistenteActive: {},
    leadsNew: { '2026-12-22': 1 },
    visitsBooked: { '2026-12-22': 1 },
  },
  since: { invoices: '2026-12-10', seats: '2026-12-14', asistenteDays: '2026-12-22' },
  ignoredCurrency: 0,
}

function data(negocio?: NegocioNumbers | null): DashboardSeries {
  const empty = {}
  return {
    today: '2026-12-23',
    generatedAt: new Date('2026-12-23T09:00:00Z'),
    series: {
      views: empty, verifiedNew: empty, activeListings: empty, spendUSD: empty, accountsNew: empty,
      contactsReal: empty, checkoutsStarted: empty, checkoutsPaid: empty, revenuePEN: empty,
    },
    analytics: null,
    listings: [],
    metaReported: null,
    since: { snapshots: null, contactLog: null, analytics: null },
    ...(negocio === undefined ? {} : { negocio }),
  } as unknown as DashboardSeries
}

const open = () => fireEvent.click(screen.getByRole('tab', { name: 'Negocio' }))

describe('Números — Negocio', () => {
  beforeEach(() => localStorage.clear())

  it('has its own tab, asks its question, and keeps the period picker', () => {
    render(<NumbersDashboard data={data(NEGOCIO)} />)
    open()
    expect(screen.getByRole('heading', { name: '¿Cómo va Negocio? Inmobiliarias, plazas y dólares' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Periodo' })).toBeTruthy()
  })

  it('shows plans, places, and the dollars charged in the period with refunds beside', () => {
    render(<NumbersDashboard data={data(NEGOCIO)} />)
    open()
    fireEvent.click(screen.getByRole('button', { name: '30 días' }))
    expect(screen.getByText('Inmobiliarias con plan').parentElement?.textContent).toContain('de 2 abiertas')
    expect(screen.getByText('Plazas pagadas').parentElement?.textContent).toContain('3')
    expect(screen.getByText('Plazas pagadas').parentElement?.textContent).toContain('2 en uso')
    // 49 + 49 + 24.50 + 4.99 charged; 49 refunded.
    const cobrado = screen.getByText('Cobrado').parentElement?.textContent ?? ''
    expect(cobrado).toContain('US$ 127.49')
    expect(cobrado).toContain('reembolsos US$ 49.00')
  })

  it('lists each month in dollars, newest first, refunds subtracted', () => {
    render(<NumbersDashboard data={data(NEGOCIO)} />)
    open()
    const r = screen.getByRole('row', { name: /^diciembre 2026/ })
    expect(within(r).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'US$ 122.50', 'US$ 4.99', 'US$ 49.00', 'US$ 78.49', '3',
    ])
  })

  it('counts AI connections by provider and state', () => {
    render(<NumbersDashboard data={data(NEGOCIO)} />)
    open()
    expect(screen.getByText('Claude')).toBeTruthy()
    expect(screen.getByText('ChatGPT')).toBeTruthy()
    expect(screen.getByText('En pausa')).toBeTruthy()
  })

  it('says so when the nightly build has not produced it yet, and never shows a name', () => {
    const { container } = render(<NumbersDashboard data={data(null)} />)
    open()
    expect(screen.getByText(/Aún no hay números de Negocio/)).toBeTruthy()
    expect(container.textContent).not.toMatch(/@/)
  })

  it('tells the reader that team accounts are left out', () => {
    render(<NumbersDashboard data={data(NEGOCIO)} />)
    open()
    expect(screen.getByText(/Sin las cuentas del equipo/)).toBeTruthy()
  })
})
