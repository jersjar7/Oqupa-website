// @vitest-environment jsdom
// PUB-10 — one listing's numbers on the website in the concept's look (board
// w-numbers): the four totals, opens per day and Cómo llegaron adding up to
// the opens. Same Analítica page (ADR-058), reached at
// /app/listings/:id/numeros (Mis propiedades → Ver números).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { Block, ListingAnalytics, OwnerAnalytics, OwnerListing } from '../types'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => undefined }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (name: string) => name === 'ownerReports' }))

const hooks = vi.hoisted(() => ({
  owner: { status: 'loading' } as unknown,
  listing: { data: null, loading: false, missing: false } as unknown,
  listingCalls: [] as Array<string | null>,
}))
vi.mock('../useOwnerAnalytics', () => ({
  useOwnerAnalytics: () => hooks.owner,
  useListingAnalytics: (id: string | null) => { hooks.listingCalls.push(id); return hooks.listing },
}))

import AnalyticsPage from '../pages/AnalyticsPage'

const block = (over: Partial<Block> = {}): Block => ({
  from: '2026-11-05', to: '2026-11-19',
  totals: { shown: 120, seen: 15, contacts: 1, saved: 2, whatsapp: null },
  previous: null,
  heat: { status: 'too-few', n: 15, min: 20 },
  sources: { status: 'ok', kind: 'via', n: 15, parts: { direct: 9, whatsapp: 3, whatsapp_estado: 1, other: 2 } },
  places: { status: 'not-recorded' },
  marks: { status: 'ok', list: [], pricesSince: '2026-11-05', photosSince: null },
  demand: { status: 'not-recorded' },
  zone: { status: 'too-few', n: 2, min: 5 },
  compare: { status: 'too-few', n: 2, min: 5 },
  daysToClose: { status: 'too-few', n: 0, min: 10 },
  contactRate: { status: 'too-few', n: 15, min: 30 },
  ...over,
})

function listing(id: string, over: Partial<OwnerListing> = {}): OwnerListing {
  return {
    id, name: 'Departamento en Castilla', sub: 'Venta · 3 hab. · 95 m²', propertyType: 'departamento', operationType: 'venta',
    status: 'active', district: 'Castilla', publishedDay: '2026-11-01', daysPublished: 19, photoCount: 6, photoKey: null, saves: 1,
    totals: { '7': { shown: 50, seen: 5, contacts: 0 }, '30': { shown: 120, seen: 15, contacts: 1 }, '90': { shown: 120, seen: 15, contacts: 1 } },
    seen: Array(15).fill(1), note: { kind: 'ok' }, ...over,
  }
}

const SEEN = [0, 1, 0, 2, 1, 0, 0, 5, 1, 1, 0, 2, 1, 1, 0] // 15 opens; 5 on 12 nov

function pageData(): OwnerAnalytics {
  return {
    ownerId: 'owner-1', today: '2026-11-20', dataTo: '2026-11-19',
    countingSince: { counts: '2026-11-05', via: '2026-11-05', place: null, whatsapp: null, prices: '2026-11-05', photos: null, searches: null },
    thresholds: {},
    featuredListingId: 'L1',
    series: { start: '2026-11-05', shown: Array(15).fill(8), seen: SEEN, contacts: Array(15).fill(0) },
    listings: [listing('L1'), listing('L2', { propertyType: 'casa', name: 'Casa en Piura', district: 'Piura' })],
    periods: { '7': block({ from: '2026-11-13' }), '30': block(), '90': block() },
  }
}

function listingData(over: Partial<Block> = {}): ListingAnalytics {
  const seven = block({
    from: '2026-11-13',
    totals: { shown: 50, seen: 5, contacts: 0, saved: 1, whatsapp: null },
    previous: { shown: 40, seen: 7, contacts: 0, saved: 1, whatsapp: null },
    sources: { status: 'too-few', n: 5, min: 10 },
    ...over,
  })
  const b = block(over)
  return { listingId: 'L1', ownerId: 'owner-1', today: '2026-11-20', series: pageData().series, periods: { '7': seven, '30': b, '90': b } }
}

let where = ''
const cleanupAndRender = (path: string) => { cleanup(); return renderAt(path) }
function Where() {
  where = useLocation().pathname
  return null
}

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/app/listings/:id/numeros" element={<><AnalyticsPage /><Where /></>} />
      <Route path="/app/analitica" element={<><AnalyticsPage /><Where /></>} />
    </Routes>
  </MemoryRouter>,
)

describe('One listing\'s numbers (PUB-10, board w-numbers)', () => {
  beforeEach(() => {
    hooks.owner = { status: 'ready', data: pageData(), refreshing: false }
    hooks.listing = { data: listingData(), loading: false, missing: false }
    hooks.listingCalls = []
    where = ''
  })

  it('opens on the listing in the address, with its name, facts and the way back', () => {
    renderAt('/app/listings/L1/numeros')
    expect(hooks.listingCalls[hooks.listingCalls.length - 1]).toBe('L1')
    expect(screen.getByRole('heading', { level: 2, name: 'Números de tu departamento en Castilla' })).toBeTruthy()
    expect(screen.getByText('Venta · 3 hab. · 95 m² · publicado el 1 de noviembre')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Mis propiedades' }).getAttribute('href')).toBe('/app/listings')
  })

  it('NEG-05: "Informe para el dueño" starts the owner report on this listing', () => {
    renderAt('/app/listings/L1/numeros')
    expect(screen.getByRole('link', { name: 'Informe para el dueño' }).getAttribute('href')).toBe('/app/analitica/informes?propiedad=L1')
  })

  it('four totals in ADR-054 words, digits, "veces" — and an unrecorded one is never a 0', () => {
    renderAt('/app/listings/L1/numeros')
    const totals = screen.getByTestId('numbers-totals')
    const cards = within(totals).getAllByRole('listitem')
    expect(cards.map((c) => c.querySelector('[data-label]')?.textContent)).toEqual(['Se mostró', 'Lo abrieron', 'Tocaron WhatsApp', 'Lo guardaron'])
    expect(cards[0]?.textContent).toContain('120')
    expect(cards[1]?.textContent).toContain('15')
    expect(cards[3]?.textContent).toContain('2')
    // WhatsApp taps are not recorded yet: a dash and the note, not "0".
    expect(cards[2]?.querySelector('[data-value]')?.textContent).toBe('—')
    expect(cards[2]?.textContent).toContain('Todavía no registramos cuándo tocan WhatsApp.')
    // No period before counting began: when we started, not a change.
    expect(screen.getByText('Sin comparación con el mes anterior: contamos desde el 5 nov.')).toBeTruthy()
    expect(cards[0]?.textContent).not.toContain('vs.')
  })

  it('the change against the period before, as a plain difference', () => {
    renderAt('/app/listings/L1/numeros')
    fireEvent.click(screen.getByRole('radio', { name: '7 días' }))
    const cards = within(screen.getByTestId('numbers-totals')).getAllByRole('listitem')
    expect(cards[0]?.textContent).toContain('+10 vs. semana anterior')
    expect(cards[1]?.textContent).toContain('−2 vs. semana anterior')
    expect(cards[3]?.textContent).toContain('Igual que la semana anterior')
  })

  it('opens per day: one bar a day, the busiest day named', () => {
    renderAt('/app/listings/L1/numeros')
    const chart = screen.getByRole('group', { name: 'Veces que lo abrieron, por día' })
    expect(within(chart).getAllByRole('listitem')).toHaveLength(15)
    expect(within(chart).getByLabelText('12 nov · 5 veces')).toBeTruthy()
    expect(screen.getByText('El día con más: 12 nov, 5 veces.')).toBeTruthy()
  })

  it('Cómo llegaron: the rows add up to the opens, and the page says so', () => {
    renderAt('/app/listings/L1/numeros')
    const how = screen.getByTestId('numbers-arrivals')
    const rows = within(how).getAllByRole('listitem').map((li) => [li.querySelector('[data-label]')?.textContent, li.querySelector('[data-value]')?.textContent])
    expect(rows).toEqual([['Dentro de Oqupa', '9'], ['Enlaces compartidos', '4'], ['Directo u otros', '2']])
    expect(within(how).getByText('WhatsApp 3 · Estado de WhatsApp 1')).toBeTruthy()
    expect(within(how).getByText(/Suman las 15 veces que lo abrieron\./)).toBeTruthy()
  })

  it('Cómo llegaron with too few opens: the ADR-058 note', () => {
    renderAt('/app/listings/L1/numeros')
    fireEvent.click(screen.getByRole('radio', { name: '7 días' }))
    expect(within(screen.getByTestId('numbers-arrivals')).getByRole('note').textContent)
      .toBe('Necesitamos más datos: hay 5 vistas con origen y hacen falta al menos 10.')
  })

  it('the longest period reads "Todo" while it holds everything counted', () => {
    renderAt('/app/listings/L1/numeros')
    expect(screen.getByRole('radio', { name: 'Todo' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: '30 días' }).getAttribute('aria-checked')).toBe('true')
  })

  it('and "90 días" once counting began before those 90 days', () => {
    const data = pageData()
    data.countingSince = { ...data.countingSince, counts: '2026-07-01' }
    data.periods['90'] = block({ from: '2026-08-22' })
    data.listings = [listing('L1', { publishedDay: '2026-07-10' }), listing('L2')]
    hooks.owner = { status: 'ready', data, refreshing: false }
    renderAt('/app/listings/L1/numeros')
    expect(screen.queryByRole('radio', { name: 'Todo' })).toBeNull()
    expect(screen.getByRole('radio', { name: '90 días' })).toBeTruthy()
  })

  it('picking another listing goes to its own numbers', () => {
    renderAt('/app/listings/L1/numeros')
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L2' } })
    expect(where).toBe('/app/listings/L2/numeros')
  })

  it('a listing that is not one of the owner\'s shows no one else\'s numbers', () => {
    renderAt('/app/listings/ZZ/numeros')
    expect(screen.getByText('No encontramos los números de esta propiedad.')).toBeTruthy()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
    expect(hooks.listingCalls.filter(Boolean)).toEqual([])
  })

  it('one listing: no Tu cartera table of one row', () => {
    renderAt('/app/listings/L1/numeros')
    expect(screen.queryByTestId('analytics-portfolio')).toBeNull()
  })

  it('an owner with one listing sees the same look at /app/analitica', () => {
    const data = pageData()
    data.listings = [listing('L1')]
    hooks.owner = { status: 'ready', data, refreshing: false }
    renderAt('/app/analitica')
    expect(screen.getByRole('heading', { level: 2, name: 'Números de tu departamento en Castilla' })).toBeTruthy()
    expect(screen.getByTestId('numbers-totals')).toBeTruthy()
  })
})

describe('One listing\'s numbers — review round 1', () => {
  beforeEach(() => {
    hooks.owner = { status: 'ready', data: pageData(), refreshing: false }
    hooks.listingCalls = []
  })

  it('published inside the period before: no change lines, one line saying why', () => {
    const data = pageData()
    data.listings = [listing('L1', { publishedDay: '2026-11-08' }), listing('L2')]
    hooks.owner = { status: 'ready', data, refreshing: false }
    hooks.listing = { data: listingData(), loading: false, missing: false }
    renderAt('/app/listings/L1/numeros')
    fireEvent.click(screen.getByRole('radio', { name: '7 días' }))
    const cards = within(screen.getByTestId('numbers-totals')).getAllByRole('listitem')
    expect(cards.some((c) => /vs\./.test(c.textContent ?? ''))).toBe(false)
    expect(screen.getByText('Sin comparación con la semana anterior: lo publicaste el 8 nov.')).toBeTruthy()
  })

  it('WhatsApp recorded only part of the period before: no change for it', () => {
    const data = pageData()
    data.countingSince = { ...data.countingSince, whatsapp: '2026-11-10' }
    data.listings = [listing('L1', { publishedDay: '2026-10-01' }), listing('L2')]
    hooks.owner = { status: 'ready', data, refreshing: false }
    hooks.listing = { data: listingData({ totals: { shown: 50, seen: 5, contacts: 0, saved: 1, whatsapp: 3 }, previous: { shown: 40, seen: 7, contacts: 0, saved: 1, whatsapp: 1 } }), loading: false, missing: false }
    renderAt('/app/listings/L1/numeros')
    fireEvent.click(screen.getByRole('radio', { name: '7 días' }))
    const cards = within(screen.getByTestId('numbers-totals')).getAllByRole('listitem')
    expect(cards[0]?.textContent).toContain('vs. semana anterior')
    expect(cards[2]?.textContent).not.toContain('vs.')
  })

  it('a load error on one listing keeps the way back', () => {
    hooks.owner = { status: 'error' }
    renderAt('/app/listings/L1/numeros')
    expect(screen.getByRole('link', { name: 'Mis propiedades' }).getAttribute('href')).toBe('/app/listings')
  })
})

describe('One listing\'s numbers — review round 2', () => {
  beforeEach(() => {
    hooks.owner = { status: 'ready', data: pageData(), refreshing: false }
    hooks.listing = { data: listingData(), loading: false, missing: false }
    hooks.listingCalls = []
  })

  it('a casa is "publicada"; a listing not built yet says when its numbers come, not "in minutes"', () => {
    renderAt('/app/listings/L2/numeros')
    expect(screen.getByText(/publicada el 1 de noviembre/)).toBeTruthy()
    cleanupAndRender('/app/listings/NEW/numeros')
    expect(screen.getByText('Si la publicaste hoy, sus números aparecen mañana.')).toBeTruthy()
  })

  it('the chart and the dates start the day it was published, not 90 days back', () => {
    const data = pageData()
    data.listings = [listing('L1', { publishedDay: '2026-11-15' }), listing('L2')]
    hooks.owner = { status: 'ready', data, refreshing: false }
    const quiet = listingData()
    quiet.series = { start: '2026-11-05', shown: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 4], seen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], contacts: Array(15).fill(0) }
    hooks.listing = { data: quiet, loading: false, missing: false }
    renderAt('/app/listings/L1/numeros')
    const chart = screen.getByRole('group', { name: 'Veces que lo abrieron, por día' })
    expect(within(chart).getAllByRole('listitem')).toHaveLength(5) // 15 to 19 nov
    const line = [...document.querySelectorAll('p[aria-live]')].map((p) => p.textContent).join('|')
    expect(line).toContain('Del 15 nov al 19 nov · lo publicaste el 15 nov')
  })

  it('on Analítica the listing picker stays at the top once used', () => {
    renderAt('/app/analitica')
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    const picker = screen.getByLabelText('Propiedad')
    const totals = screen.getByTestId('numbers-totals')
    expect(picker.compareDocumentPosition(totals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('One listing\'s numbers — review round 3', () => {
  beforeEach(() => {
    hooks.owner = { status: 'ready', data: pageData(), refreshing: false }
    hooks.listing = { data: listingData(), loading: false, missing: false }
    hooks.listingCalls = []
  })

  it('turned back on: a new publication day does not cut off the days it was already seen', () => {
    const data = pageData()
    data.listings = [listing('L1', { publishedDay: '2026-11-15' }), listing('L2')]
    hooks.owner = { status: 'ready', data, refreshing: false }
    renderAt('/app/listings/L1/numeros')
    const chart = screen.getByRole('group', { name: 'Veces que lo abrieron, por día' })
    expect(within(chart).getAllByRole('listitem')).toHaveLength(15)
    expect(screen.getByText('El día con más: 12 nov, 5 veces.')).toBeTruthy()
  })

  it('published after the last counted day: the not-yet note, not a row of unknown 0s', () => {
    const data = pageData()
    data.listings = [listing('L1', { publishedDay: '2026-11-20' }), listing('L2')]
    hooks.owner = { status: 'ready', data, refreshing: false }
    renderAt('/app/listings/L1/numeros')
    expect(screen.getByText('Si lo publicaste hoy, sus números aparecen mañana.')).toBeTruthy()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Del 20 nov al 19 nov/)
  })
})
