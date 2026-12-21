// @vitest-environment jsdom
// NEG-06 — Analítica General and Mapa (boards w-an-general, w-an-map,
// w-an-heat, w-an-region, w-an-empty). The gate: the rows of the district map
// add up to the opens on General; a district under 3 people sits in "Otros
// distritos" (AN-00); a new account shows only real small numbers and dashed
// cards; while loading, grey shapes and never a number.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, OwnerAnalytics, OwnerListing } from '../types'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => undefined }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false }))
// The Mapbox map itself is not drawn in jsdom: a stand-in shows what it would shade.
vi.mock('../components/DistrictMap', () => ({
  RAMPS: { green: ['map-1', 'map-2', 'map-3', 'map-4', 'map-5'], heat: ['yellow-soft', 'accent', 'primary', 'primary-hover'] },
  default: ({ level, shaded, tone = 'green', still }: { level: string; shaded: Record<string, number>; tone?: string; still?: boolean }) => (
    <div data-testid={still ? 'mini-map' : 'big-map'} data-level={level} data-tone={tone} data-shaded={JSON.stringify(shaded)} />
  ),
}))

const hooks = vi.hoisted(() => ({ owner: { status: 'loading' } as unknown }))
vi.mock('../useOwnerAnalytics', () => ({
  useOwnerAnalytics: () => hooks.owner,
  useListingAnalytics: () => ({ data: null, loading: false, missing: true }),
}))

import AnalyticsPage from '../pages/AnalyticsPage'

// The concept's Sol del Norte, 30 days: shown 6,200, opened 420, saved 58, WhatsApp 31; 38 of 420 opens with a place.
const solBlock = (over: Partial<Block> = {}): Block => ({
  from: '2026-11-07', to: '2026-12-06',
  totals: { shown: 6200, seen: 420, contacts: 40, saved: 58, whatsapp: 31 },
  previous: { shown: 5500, seen: 360, contacts: 30, saved: 52, whatsapp: 28 },
  heat: { status: 'ok', n: 420, cells: Array.from({ length: 84 }, (_, k) => k % 7), best: { day: 5, slot: 9 } },
  sources: { status: 'ok', kind: 'via', n: 420, parts: { direct: 300, whatsapp: 60, other: 60 } },
  places: {
    status: 'ok', n: 14, districts: { PE200101: 8, PE200104: 4 }, away: {}, since: '2026-11-01',
    opens: { districts: { PE200101: 21, PE200104: 12 }, away: {}, other: 5, none: 382 },
  },
  looked: { status: 'ok', n: 340, districts: { PE200101: 96, PE200104: 88, PE200105: 71, PE200601: 49, PE200501: 33, PE200701: 3 } },
  marks: { status: 'ok', list: [], pricesSince: '2026-11-01', photosSince: '2026-11-01' },
  ...over,
})

function listing(id: string, district: string): OwnerListing {
  return {
    id, name: `Casa ${id}`, sub: 'Venta', propertyType: 'casa', operationType: 'venta', status: 'active', district,
    publishedDay: '2026-10-01', daysPublished: 60, photoCount: 6, photoKey: null, saves: 1,
    totals: { '7': { shown: 1, seen: 1, contacts: 0 }, '30': { shown: 1, seen: 1, contacts: 0 }, '90': { shown: 1, seen: 1, contacts: 0 } },
    seen: [], note: { kind: 'ok' },
  }
}

function page(block: Block, listings = [listing('L1', 'Piura'), listing('L2', 'Castilla'), listing('L3', 'Castilla')]): OwnerAnalytics {
  return {
    ownerId: 'owner-1', today: '2026-12-07', dataTo: '2026-12-06',
    countingSince: { counts: '2026-09-01', via: '2026-09-01', place: '2026-11-01', whatsapp: '2026-09-01', searches: '2026-09-01' },
    thresholds: {}, featuredListingId: 'L1',
    series: { start: '2026-09-08', shown: Array(90).fill(200), seen: Array(90).fill(14), contacts: Array(90).fill(1) },
    listings,
    periods: { '7': block, '30': block, '90': block },
  }
}

const renderPage = () => render(<MemoryRouter><AnalyticsPage /></MemoryRouter>)
const tab = (name: string) => screen.getByRole('tab', { name })

describe('NEG-06 General', () => {
  beforeEach(() => { hooks.owner = { status: 'ready', data: page(solBlock()), refreshing: false } })

  // WEB-AN (ADR-102, w-s-an): the drawing changed from four cards to a mosaic — the main number sits in its chart.
  it('opens on General: the main number in its chart and the widgets, with their real numbers', () => {
    renderPage()
    expect(tab('General').getAttribute('aria-selected')).toBe('true')
    const value = (id: string) => within(screen.getByTestId(id)).getAllByText((_, el) => el?.hasAttribute('data-value') ?? false)[0]!.textContent
    expect(value('analytics-trend')).toBe('420')
    expect(value('analytics-whatsapp')).toBe('31')
    expect(value('analytics-saved')).toBe('58')
    expect(value('analytics-shown')).toBe('6,200')
  })

  it('every part of the drawing is there, and the four total cards it no longer draws are not', () => {
    renderPage()
    for (const id of ['analytics-trend', 'analytics-whatsapp', 'analytics-saved', 'analytics-shown', 'analytics-most-viewed', 'analytics-places-card']) {
      expect(screen.getByTestId(id)).toBeTruthy()
    }
    expect(within(screen.getByTestId('analytics-trend')).getByText('Las abrieron · estos 30 días')).toBeTruthy()
    // WEB-AN2: the funnel, the hours and the arrivals are drawn back below the mosaic; the four total cards are not.
    for (const id of ['analytics-funnel', 'analytics-heat', 'analytics-sources']) expect(screen.getByTestId(id)).toBeTruthy()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
  })

  it('the district card: a small map of the districts with a number, and how many opens have a place', () => {
    renderPage()
    const card = screen.getByTestId('analytics-places-card')
    expect(JSON.parse(within(card).getByTestId('mini-map').getAttribute('data-shaded')!)).toEqual({ PE200101: 21, PE200104: 12 })
    expect(within(card).getByText('Con ubicación: 38 de 420 aperturas')).toBeTruthy()
  })

  it('Ver mapa → opens the Mapa tab on Distritos', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Ver mapa →' }))
    expect(tab('Mapa').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('analytics-map-tab').getAttribute('data-mode')).toBe('distritos')
  })

  it('the tabs move with the arrow keys', () => {
    renderPage()
    fireEvent.keyDown(tab('General'), { key: 'ArrowRight' })
    expect(tab('Mapa').getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab('Mapa'), { key: 'ArrowRight' })
    expect(tab('Propiedad').getAttribute('aria-selected')).toBe('true')
  })
})

describe('NEG-06 Mapa · distritos — the gate', () => {
  beforeEach(() => { hooks.owner = { status: 'ready', data: page(solBlock()), refreshing: false } })

  it('the four rows add up to the opens on General: Piura 21 + Castilla 12 + Otros distritos 5 + Sin ubicación 382 = 420', () => {
    renderPage()
    const opensOnGeneral = Number(screen.getByTestId('opens-number').textContent!.replace(/,/g, ''))
    fireEvent.click(tab('Mapa'))
    const panel = screen.getByTestId('analytics-places-rows')
    const bars = within(panel).getByTestId('analytics-place-bars')
    const named = within(bars).getAllByRole('listitem').map((li) => [
      li.querySelector('[data-label]')!.textContent, Number(li.querySelector('[data-value]')!.firstChild!.textContent!.replace(/,/g, '')),
    ])
    expect(named).toEqual([['Piura', 21], ['Castilla', 12]])
    const other = Number(panel.querySelector('[data-row="other"] .tabular-nums')!.textContent)
    const none = Number(panel.querySelector('[data-row="none"] .tabular-nums')!.textContent)
    expect(other).toBe(5)
    expect(none).toBe(382)
    expect(named.reduce((s, [, n]) => s + (n as number), 0) + other + none).toBe(opensOnGeneral)
    expect(within(panel).getByText('Suman las 420 veces que las abrieron.', { exact: false })).toBeTruthy()
  })

  it('a district with fewer than 3 people has no row and no colour: it sits in Otros distritos', () => {
    renderPage()
    fireEvent.click(tab('Mapa'))
    const shaded = JSON.parse(screen.getByTestId('big-map').getAttribute('data-shaded')!)
    expect(Object.keys(shaded).sort()).toEqual(['PE200101', 'PE200104'])
    expect(screen.getByText('menos de 3 personas cada uno')).toBeTruthy()
    expect(screen.getByText('Solo distritos, nunca la ubicación exacta.')).toBeTruthy()
  })

  it('Región: the same figures one level up — Provincia de Piura 33', () => {
    renderPage()
    fireEvent.click(tab('Mapa'))
    fireEvent.click(screen.getByRole('radio', { name: 'Región' }))
    const map = screen.getByTestId('big-map')
    expect(map.getAttribute('data-level')).toBe('province')
    expect(JSON.parse(map.getAttribute('data-shaded')!)).toEqual({ PE2001: 33 })
    expect(screen.getByText('Provincia de Piura')).toBeTruthy()
    expect(screen.getByText('Piura y Castilla')).toBeTruthy()
  })

  it('Calor: where people look on the map, by district, and how many of your homes are there', () => {
    renderPage()
    fireEvent.click(tab('Mapa'))
    fireEvent.click(screen.getByRole('radio', { name: 'Calor' }))
    const bars = screen.getByTestId('analytics-looked-bars')
    expect(within(bars).getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByTestId('big-map').getAttribute('data-tone')).toBe('heat')
    expect(screen.getByText('En Piura, el distrito que más miran, tienes 1 de tus 3 propiedades.')).toBeTruthy()
  })

  it('Calor with no home there: 0 stays 0', () => {
    hooks.owner = { status: 'ready', data: page(solBlock(), [listing('L1', 'Sullana'), listing('L2', 'Paita')]), refreshing: false }
    renderPage()
    fireEvent.click(tab('Mapa'))
    fireEvent.click(screen.getByRole('radio', { name: 'Calor' }))
    expect(screen.getByText('En Piura, el distrito que más miran, tienes 0 de tus 2 propiedades.')).toBeTruthy()
  })
})

describe('NEG-06 a brand-new account (w-an-empty)', () => {
  const fresh = () => solBlock({
    totals: { shown: 64, seen: 9, contacts: 0, saved: 2, whatsapp: 0 },
    previous: null,
    heat: { status: 'too-few', n: 9, min: 20 },
    sources: { status: 'too-few', kind: 'via', n: 9, min: 10 },
    places: { status: 'too-few', n: 1, min: 3, since: '2026-12-05', opens: { districts: {}, away: {}, other: 0, none: 9 } },
    looked: { status: 'too-few', n: 4, min: 20 },
  })
  beforeEach(() => { hooks.owner = { status: 'ready', data: page(fresh()), refreshing: false } })

  it('real small numbers, and 0 stays 0', () => {
    renderPage()
    const value = (id: string) => within(screen.getByTestId(id)).getAllByText((_, el) => el?.hasAttribute('data-value') ?? false)[0]!.textContent
    expect([value('analytics-shown'), value('analytics-trend'), value('analytics-saved'), value('analytics-whatsapp')]).toEqual(['64', '9', '2', '0'])
    expect(within(screen.getByTestId('analytics-whatsapp')).getByText('Nadie tocó WhatsApp en estos días.')).toBeTruthy()
  })

  // WEB-AN (w-s-an-2, m-w-s-an-3): a part with too little is one compact line, not a tall dashed card.
  it('the part with too little is a compact line, never a made-up number', () => {
    renderPage()
    const card = screen.getByTestId('analytics-places-card')
    expect(card.hasAttribute('data-compact-empty')).toBe(true)
    expect(card.hasAttribute('data-dashed')).toBe(false)
    expect(within(card).getByText('Aún no hay datos de lugar. Un distrito aparece cuando 3 personas o más las abren desde ahí.')).toBeTruthy()
  })

  it('the map still adds up — no named district, Otros distritos 0, Sin ubicación 9 = 9 (0 stays 0)', () => {
    renderPage()
    fireEvent.click(tab('Mapa'))
    const panel = screen.getByTestId('analytics-places-rows')
    expect(within(panel).getByText('Todavía ningún distrito por separado.')).toBeTruthy()
    expect(panel.querySelector('[data-row="other"] .tabular-nums')!.textContent).toBe('0')
    expect(panel.querySelector('[data-row="none"] .tabular-nums')!.textContent).toBe('9')
    expect(JSON.parse(screen.getByTestId('big-map').getAttribute('data-shaded')!)).toEqual({})
  })

  it('Calor with too few searches is a dashed card', () => {
    renderPage()
    fireEvent.click(tab('Mapa'))
    fireEvent.click(screen.getByRole('radio', { name: 'Calor' }))
    expect(screen.getByTestId('analytics-heatmap').hasAttribute('data-dashed')).toBe(true)
  })

  it('a record from before the place rows existed never shows people as opens', () => {
    const old = fresh()
    old.places = { status: 'ok', n: 3, districts: { PE200104: 3 }, away: {}, since: '2026-11-01' }
    hooks.owner = { status: 'ready', data: page(old), refreshing: false }
    renderPage()
    expect(screen.getByTestId('analytics-places-card').hasAttribute('data-compact-empty')).toBe(true)
    fireEvent.click(tab('Mapa'))
    expect(screen.queryByTestId('analytics-places-rows')).toBeNull()
  })
})

describe('NEG-06 loading', () => {
  it('grey shapes, no spinner and no number', () => {
    hooks.owner = { status: 'loading' }
    renderPage()
    const sk = screen.getByTestId('analytics-skeleton')
    expect(sk.textContent).toBe('')
    expect(document.querySelector('[data-spinner]')).toBeNull()
  })
})
