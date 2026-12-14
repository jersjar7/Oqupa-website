// @vitest-environment jsdom
// Números → Asistente (AS-10, platform spec 06 §17): yesterday's output-check
// blocks, refusals and cost per asesor, read from asistenteMonitor (written
// nightly by the server, readable only by the metrics list). Asked for only
// when the tab is opened.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, fireEvent, cleanup } from '@testing-library/react'
import NumbersDashboard from '../NumbersDashboard'
import type { DashboardSeries } from '@/hooks/useDashboardSeries'
import type { AsistenteReport } from '@/services/asistenteMonitorService'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})

const listMock = vi.fn()
vi.mock('@/services/asistenteMonitorService', async (orig) => {
  const actual = await orig<typeof import('@/services/asistenteMonitorService')>()
  return { ...actual, listAsistenteReports: () => listMock() }
})

function data(): DashboardSeries {
  const empty = {}
  return {
    today: '2026-12-14',
    generatedAt: new Date('2026-12-14T09:00:00Z'),
    series: {
      views: empty, verifiedNew: empty, activeListings: empty, spendUSD: empty, accountsNew: empty,
      contactsReal: empty, checkoutsStarted: empty, checkoutsPaid: empty, revenuePEN: empty,
    },
    analytics: null,
    listings: [],
    metaReported: null,
    since: { snapshots: null, contactLog: null, analytics: null, phoneStepFailures: null },
  } as unknown as DashboardSeries
}

function report(day: string, over: Partial<AsistenteReport> = {}): AsistenteReport {
  return {
    day,
    totals: { turns: 40, modelTurns: 36, blocked: 6, fallbacks: 2, refusals: 1, handoffs: 3, ceiling: 0, errors: 0, costMicros: 1234567 },
    checks: { money: 3, negotiation: 2, other_people: 1 },
    asesores: [
      { uid: 'u1', name: 'Jorge R.', simulated: false, turns: 30, modelTurns: 28, blocked: 5, fallbacks: 2, refusals: 1, handoffs: 2, ceiling: 0, errors: 0, costMicros: 1100000, calls: 60, voiceNotes: 2 },
      { uid: 'u2', name: 'Lucía P.', simulated: true, turns: 10, modelTurns: 8, blocked: 1, fallbacks: 0, refusals: 0, handoffs: 1, ceiling: 0, errors: 0, costMicros: 134567, calls: 12, voiceNotes: 0 },
    ],
    memory: { checked: 12, unchecked: 0, repaired: 1, drift: { wrong_owner: 1, source_mismatch: 2 } },
    model: { name: 'claude-haiku-5-5', promptVersion: 'r3', retiresNotBefore: '2027-10-07', daysLeft: 298 },
    alerts: [{ code: 'cost_high', uid: 'u1', value: 1100000 }],
    truncated: false,
    ...over,
  }
}

async function openTab() {
  render(<NumbersDashboard data={data()} />)
  fireEvent.click(screen.getByRole('tab', { name: 'Asistente' }))
}

beforeEach(() => {
  // Only the clock: "Ayer" is Lima's yesterday of 14 Dec 2026.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T15:00:00Z'))
  listMock.mockReset()
  try { localStorage.clear() } catch { /* jsdom */ }
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Números → Asistente', () => {
  it('is a tab for everyone on Números, and asks for nothing until it is opened', () => {
    listMock.mockResolvedValue([])
    render(<NumbersDashboard data={data()} />)
    expect(screen.getByRole('tab', { name: 'Asistente' })).toBeTruthy()
    expect(listMock).not.toHaveBeenCalled()
  })

  it('shows yesterday: blocks, fallbacks, refusals and the cost, in dollars', async () => {
    listMock.mockResolvedValue([report('2026-12-13'), report('2026-12-12')])
    await openTab()
    const day = await screen.findByRole('region', { name: /Ayer/ })
    expect(within(day).getByText('Bloqueadas por el control').parentElement?.textContent).toContain('6')
    expect(within(day).getByText('Respuestas de reserva').parentElement?.textContent).toContain('2')
    expect(within(day).getByText('Rechazos del modelo').parentElement?.textContent).toContain('1')
    expect(within(day).getByText('Costo del día').parentElement?.textContent).toContain('US$ 1.23')
  })

  it('lists the cost per asesor, highest first, and marks the simulator tests', async () => {
    listMock.mockResolvedValue([report('2026-12-13')])
    await openTab()
    const table = await screen.findByRole('table', { name: 'Costo por asesor' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows[0]!.textContent).toContain('Jorge R.')
    expect(rows[0]!.textContent).toContain('US$ 1.10')
    expect(rows[1]!.textContent).toContain('Lucía P.')
    expect(rows[1]!.textContent).toContain('Prueba')
    expect(rows[0]!.textContent).not.toContain('Prueba')
  })

  it('says in plain words what the control blocked and what the alert was', async () => {
    listMock.mockResolvedValue([report('2026-12-13')])
    await openTab()
    const checks = await screen.findByRole('list', { name: 'Qué bloqueó el control' })
    expect(checks.textContent).toContain('Cifras de dinero')
    expect(checks.textContent).toContain('Negociar el precio')
    expect(checks.textContent).toContain('Otras personas')
    const alerts = screen.getByRole('list', { name: 'Alertas del día' })
    expect(alerts.textContent).toContain('Jorge R. gastó US$ 1.10 en un día')
  })

  it('shows the memory check, with a mix-up between buyers called out', async () => {
    listMock.mockResolvedValue([report('2026-12-13')])
    await openTab()
    const memory = await screen.findByRole('region', { name: 'Memoria' })
    expect(memory.textContent).toContain('12 conversaciones revisadas')
    expect(memory.textContent).toContain('1 dato bajo otro comprador o asesor')
  })

  it('names the model, the earliest date it can retire, and the rule before changing it', async () => {
    listMock.mockResolvedValue([report('2026-12-13')])
    await openTab()
    const model = await screen.findByRole('region', { name: 'Modelo' })
    expect(model.textContent).toContain('Claude Haiku 5.5')
    expect(model.textContent).toContain('7 de octubre de 2027')
    expect(model.textContent).toContain('298 días')
    expect(model.textContent).toMatch(/se repite la evaluación/)
  })

  it('shows the last days side by side', async () => {
    listMock.mockResolvedValue([report('2026-12-13'), report('2026-12-12', { totals: { ...report('x').totals, blocked: 9 } })])
    await openTab()
    const table = await screen.findByRole('table', { name: 'Últimos días' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(table.textContent).toContain('12 dic')
  })

  it('a report older than yesterday says which day it is', async () => {
    listMock.mockResolvedValue([report('2026-12-10')])
    await openTab()
    expect(await screen.findByRole('region', { name: /10 dic/ })).toBeTruthy()
    expect(screen.queryByRole('region', { name: /Ayer/ })).toBeNull()
  })

  it('no report yet: says so, with no zeros invented', async () => {
    listMock.mockResolvedValue([])
    await openTab()
    expect(await screen.findByText(/Todavía no hay informes de la asistente/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('a refused read says it is only for the team', async () => {
    listMock.mockRejectedValue(Object.assign(new Error('denied'), { code: 'permission-denied' }))
    await openTab()
    expect(await screen.findByText(/No pudimos abrir el informe/)).toBeTruthy()
  })
})

describe('normalizeReport', () => {
  it('a partial report never shows NaN', async () => {
    const { normalizeReport } = await vi.importActual<typeof import('@/services/asistenteMonitorService')>('@/services/asistenteMonitorService')
    const r = normalizeReport({ day: '2026-12-13', totals: { turns: 2 }, asesores: [{ uid: 'u1' }] })
    expect(r.totals.costMicros).toBe(0)
    expect(r.asesores[0]).toMatchObject({ name: 'Sin nombre', costMicros: 0, turns: 0 })
    expect(r.alerts).toEqual([])
    expect(r.memory).toBeNull()
  })
})
