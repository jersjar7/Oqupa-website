// @vitest-environment jsdom
// PE-08 (ADR-096) — Analítica for any departamento: three parts, the «Perú» view,
// Mercado with the departamento chip. Behind `peruWide` (on here); off is covered by the older suites.
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Block, Market, OwnerListing } from '../types'

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => true }))
vi.mock('@/lib/map/peruPlaces', () => {
  const dep: Record<string, string> = { PE13: 'La Libertad', PE15: 'Lima', PE20: 'Piura' }
  const dist: Record<string, string> = { PE130101: 'Trujillo', PE200101: 'Piura' }
  const index = {
    departmentCodes: Object.keys(dep),
    departmentName: (c: string) => dep[c] ?? null,
    districtName: (c: string) => dist[c] ?? null,
    fileOf: (c: string) => ({ PE13: 'PE13-la-libertad.geojson', PE15: 'PE15-lima.geojson' } as Record<string, string>)[c] ?? null,
  }
  return { PeruPlaces: { load: () => Promise.resolve(index) } }
})
vi.mock('../components/DistrictMap', () => ({
  RAMPS: { green: ['map-1'], heat: ['accent'] },
  default: (p: { level: string; shaded: Record<string, number>; outlinesUrl?: string; outlineCode?: string; frame?: string }) => (
    <div data-testid="big-map" data-level={p.level} data-url={p.outlinesUrl ?? ''} data-outline={p.outlineCode ?? ''} data-frame={p.frame ?? ''} data-shaded={JSON.stringify(p.shaded)} />
  ),
}))

import MapTab from '../components/MapTab'
import MarketTab from '../components/MarketTab'

const counts = {
  districts: { PE130101: 11 }, otherDistricts: 0, departments: { PE15: 6 }, otherDepartments: 0, abroad: 0, away: {},
}
const block = (over: Partial<Block> = {}): Block => ({
  from: '2026-11-07', to: '2026-12-06',
  totals: { shown: 100, seen: 20, contacts: 1, saved: 1, whatsapp: 1 },
  previous: null,
  heat: { status: 'too-few', n: 1, min: 20 },
  sources: { status: 'too-few', n: 1, min: 10 },
  places: {
    status: 'ok', n: 8, districts: { PE130101: 5, PE150101: 4 }, away: {}, since: '2026-11-01',
    national: { frame: 'PE13', ...counts, districts: { PE130101: 5 }, departments: { PE15: 4 }, opens: { ...counts, abroad: 3, none: 0 } },
  },
  looked: { status: 'ok', n: 50, districts: { PE130101: 30, PE150101: 20 } },
  marks: { status: 'ok', list: [], pricesSince: null, photosSince: null },
  ...over,
} as unknown as Block)
const listings: OwnerListing[] = []

describe('Mapa framed on the listing\'s departamento', () => {
  it('a Trujillo listing frames La Libertad; Lima shows as a departamento row; outside Peru as one line', async () => {
    render(<MapTab block={block()} listings={listings} />)
    await waitFor(() => expect(screen.getByTestId('big-map').getAttribute('data-url')).toBe('/boundaries/peru/PE13-la-libertad.geojson'))
    expect(screen.getByTestId('big-map').getAttribute('data-frame')).toBe('PE13')
    const panel = screen.getByTestId('analytics-places-rows')
    expect(within(panel).getByText(/Departamento de La Libertad, por distrito/i)).toBeTruthy()
    expect(within(panel).getByText('Trujillo')).toBeTruthy()
    expect(within(panel).getByText(/Resto del Perú, por departamento/i)).toBeTruthy()
    expect(within(panel).getByText('Lima')).toBeTruthy()
    expect(within(panel).getByText('Fuera del Perú')).toBeTruthy()
    expect(within(panel).queryByText('Fuera de Piura')).toBeNull()
    // the rows add up: 11 + 6 + 3 located of 20
    expect(within(panel).getByText(/Sabemos el lugar de 20 de 20 aperturas/)).toBeTruthy()
  })

  it('the third view is «Perú»: the country by departamento, the framed one outlined', async () => {
    render(<MapTab block={block()} listings={listings} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Perú' }))
    await waitFor(() => expect(JSON.parse(screen.getByTestId('big-map').getAttribute('data-shaded') ?? '{}')).toEqual({ PE13: 11, PE15: 6 }))
    const map = screen.getByTestId('big-map')
    expect(map.getAttribute('data-level')).toBe('department')
    expect(map.getAttribute('data-outline')).toBe('PE13')
  })

  it('Calor is framed on the departamento: only its districts', async () => {
    render(<MapTab block={block()} listings={listings} mode="calor" />)
    await waitFor(() => expect(screen.getByTestId('big-map').getAttribute('data-url')).toContain('PE13'))
    expect(JSON.parse(screen.getByTestId('big-map').getAttribute('data-shaded') ?? '{}')).toEqual({ PE130101: 30 })
  })
})

describe('Mercado by departamento', () => {
  const side = (homes: number) => ({ status: 'ok' as const, homes, newListings: 1, pricePerM2: { status: 'ok' as const, median: 500 }, daysToClose: { status: 'too-few' as const } })
  const market = {
    status: 'ok', day: '2026-12-18', newListingsWindow: null, closesWindow: null, thresholds: { homes: 5, accounts: 3 },
    districts: {
      PE200101: { name: 'Piura', venta: side(168), alquiler: side(10) },
      PE130101: { name: 'Trujillo', venta: { status: 'too-few' }, alquiler: { status: 'too-few' } },
    },
  } as unknown as Market

  it('Piura unchanged: its districts and numbers; La Libertad says «Necesitamos más datos»', async () => {
    render(<MarketTab market={market} />)
    expect(screen.getByTestId('market-row-PE200101')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('market-department')).toBeTruthy())
    fireEvent.change(screen.getByTestId('market-department'), { target: { value: 'PE13' } })
    expect(screen.getByTestId('analytics-market-thin').textContent).toMatch(/Necesitamos más datos/)
    expect(screen.queryByTestId('market-row-PE200101')).toBeNull()
  })

  it('opens on the listings\' departamento', async () => {
    render(<MarketTab market={market} frame="PE13" />)
    expect(screen.getByTestId('analytics-market-thin')).toBeTruthy()
  })
})
