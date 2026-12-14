// @vitest-environment jsdom
// NEG-06 — General's "Las abrieron, por día": this period and the one before;
// the price changes the old Tendencia marked keep their list under the chart
// (break-it rounds 2–3: no words drawn on the chart, the list names each one).
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import OpensTrend from '../components/OpensTrend'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})

const series = { start: '2026-09-01', shown: Array(60).fill(10), seen: Array.from({ length: 60 }, (_, k) => (k < 30 ? 1 : 2)), contacts: Array(60).fill(0) }
const block = { from: '2026-10-01', to: '2026-10-30', previous: { shown: 300, seen: 30, contacts: 0, saved: 0, whatsapp: null } }
const marks = {
  status: 'ok' as const,
  list: [{ day: '2026-10-06', kind: 'price-down' as const, listingId: 'L1' }, { day: '2026-10-16', kind: 'price-up' as const, listingId: 'L2' }],
  pricesSince: '2026-05-01',
  photosSince: '2026-05-01',
}
const names = { L1: 'Casa en Piura', L2: 'Departamento en Castilla' }

describe('OpensTrend', () => {
  it('this period against the one before, with its legend and the busiest day', () => {
    render(<OpensTrend series={series} block={block} period="30" marks={marks} listingNames={names} />)
    expect(screen.getByText('Estos 30 días')).toBeTruthy()
    expect(screen.getByText('Los 30 días anteriores')).toBeTruthy()
    expect(screen.getByText('El día con más: 30 oct, 2 veces.')).toBeTruthy()
  })

  it('no period before: no dashed line (the totals above say it once)', () => {
    render(<OpensTrend series={series} block={{ ...block, previous: null }} period="30" marks={marks} listingNames={names} />)
    expect(screen.queryByText('Los 30 días anteriores')).toBeNull()
    expect(screen.queryByText(/Sin comparación/)).toBeNull()
  })

  it('0 stays 0: a period with no opens says 0 veces', () => {
    const zero = { ...series, seen: Array(60).fill(0) }
    render(<OpensTrend series={zero} block={block} period="30" marks={marks} listingNames={names} />)
    expect(screen.getByText('Ningún día las abrieron: 0 veces en estos días.')).toBeTruthy()
  })

  it('no days at all: the dashed card, never an empty chart', () => {
    render(<OpensTrend series={undefined} block={block} period="30" marks={marks} listingNames={names} />)
    expect(screen.getByText('Necesitamos más datos.')).toBeTruthy()
  })

  it('price changes are named under the chart, with the listing', () => {
    render(<OpensTrend series={series} block={block} period="30" marks={marks} listingNames={names} />)
    expect(screen.getByText('6 oct: bajaste el precio — Casa en Piura')).toBeTruthy()
    expect(screen.getByText('16 oct: subiste el precio — Departamento en Castilla')).toBeTruthy()
  })

  it('more than six changes: the newest six and a count of the older ones', () => {
    const list = Array.from({ length: 8 }, (_, i) => ({ day: `2026-10-${String(3 * i + 1).padStart(2, '0')}`, kind: 'price-down' as const, listingId: 'L1' }))
    render(<OpensTrend series={series} block={block} period="30" marks={{ ...marks, list }} listingNames={names} />)
    expect(screen.getByText(/^22 oct: bajaste el precio/)).toBeTruthy()
    expect(screen.queryByText(/^1 oct: bajaste el precio/)).toBeNull()
    expect(screen.getByText('y 2 cambios anteriores')).toBeTruthy()
  })
})
