// @vitest-environment jsdom
// WEB-AN (ADR-102, boards w-s-an, w-s-an-2, m-w-s-an*) — the mosaic's widgets.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, OwnerListing } from '../types'

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false }))
vi.mock('../components/DistrictMap', () => ({ default: () => <div /> }))
const copy = vi.hoisted(() => vi.fn(async () => true))
vi.mock('@/app/features/share/shareKit', () => ({ copyText: copy }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { shareListing: vi.fn() } }))

import GeneralTab from '../components/GeneralTab'

const block = (over: Partial<Block> = {}): Block => ({
  from: '2026-11-07', to: '2026-12-06',
  totals: { shown: 6200, seen: 420, contacts: 0, saved: 58, whatsapp: 31 },
  previous: null,
  heat: { status: 'too-few', n: 0, min: 20 },
  sources: { status: 'too-few', n: 0, min: 10 },
  places: { status: 'not-recorded' },
  marks: { status: 'ok', list: [], pricesSince: null, photosSince: null },
  ...over,
})

const listing = (id: string, name: string, seen7: number, seen30: number, extra: Partial<OwnerListing> = {}): OwnerListing => ({
  id, name, sub: 'Venta · 4 hab. · 240 m²', propertyType: 'casa', operationType: 'venta', status: 'active', district: null,
  publishedDay: null, daysPublished: null, photoCount: 5, photoKey: `photo-${id}`, saves: 0,
  totals: {
    '7': { shown: 310, seen: seen7, contacts: 0, saved: 4, whatsapp: 3 },
    '30': { shown: 900, seen: seen30, contacts: 0, saved: 9, whatsapp: 5 },
    '90': { shown: 900, seen: seen30, contacts: 0 },
  },
  seen: [], note: { kind: 'ok' }, ...extra,
})

const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(7 + i).padStart(2, '0')}`.replace(/2026-11-(3[1-9]|[4-9]\d)/, (_, d) => `2026-12-${String(Number(d) - 30).padStart(2, '0')}`))
const series = { start: '2026-11-07', shown: days.map(() => 200), seen: days.map((_, i) => (i === 20 ? 20 : i === 29 ? 13 : 12)), contacts: days.map(() => 0) }

const list5 = [
  listing('a', 'Casa en Los Ejidos', 21, 64), listing('b', 'Casa en El Chipe', 9, 52), listing('c', 'Casa en El Chipe 2', 8, 41),
  listing('d', 'Casa en Miraflores', 5, 33), listing('e', 'Departamento en Los Ejidos', 3, 27), listing('f', 'Otra', 0, 0),
]

const renderTab = (over: { listings?: OwnerListing[]; block?: Block; period?: '7' | '30' | '90'; countingSince?: string | null } = {}) => {
  const props = {
    block: over.block ?? block(), series, period: over.period ?? ('30' as const), countingSince: over.countingSince === undefined ? '2026-11-05' : over.countingSince,
    onSeeMap: vi.fn(), onSeeProperties: vi.fn(), listings: over.listings ?? list5, weekBlock: { from: '2026-11-30', to: '2026-12-06' },
  }
  render(<MemoryRouter><GeneralTab {...props} /></MemoryRouter>)
  return props
}

beforeEach(() => { copy.mockClear() })

describe('the main number in its chart', () => {
  it('420 with one plain sentence, the end label with the last counted day, no y-axis scale', () => {
    renderTab()
    const hero = screen.getByTestId('analytics-trend')
    expect(within(hero).getByText('Las abrieron · estos 30 días')).toBeTruthy()
    expect(within(hero).getByTestId('opens-number').textContent).toBe('420')
    expect(within(hero).getByText(/^Unas 14 al día; el día con más fue el .*, con 20\.$/)).toBeTruthy()
    expect(hero.querySelector('[data-end-label]')!.textContent).toBe('6 dic · 13')
    expect(hero.querySelector('.recharts-yAxis, .recharts-cartesian-grid')).toBeNull()
  })

  it('says once that there is no month before to compare with', () => {
    renderTab()
    expect(screen.getByTestId('no-compare').textContent).toBe('Contamos desde el 5 nov, así que aún no hay un mes anterior con qué comparar.')
  })

  it('names no comparison when there is one (nothing is made up)', () => {
    renderTab({ block: block({ previous: { shown: 1, seen: 100, contacts: 0, saved: 0, whatsapp: null } }) })
    expect(screen.queryByTestId('no-compare')).toBeNull()
  })
})

describe('the widgets', () => {
  it('each has one plain sentence from the real counts', () => {
    renderTab()
    expect(within(screen.getByTestId('analytics-whatsapp')).getByText('1 de cada 14 veces que las abrieron, alguien tocó WhatsApp para escribirte.')).toBeTruthy()
    expect(within(screen.getByTestId('analytics-saved')).getByText('De cada 7 veces que las abrieron, 1 terminó en Guardados.')).toBeTruthy()
    expect(within(screen.getByTestId('analytics-shown')).getByText('En el mapa y en las listas. De cada 100 veces que se mostraron, las abrieron 7.')).toBeTruthy()
  })

  it('WhatsApp has one action: «Ver por propiedad», which opens the Propiedad tab', () => {
    const props = renderTab()
    fireEvent.click(screen.getByRole('button', { name: /Ver por propiedad/ }))
    expect(props.onSeeProperties).toHaveBeenCalledTimes(1)
  })

  it('«Se mostraron» has no action and Guardados has none', () => {
    renderTab()
    expect(within(screen.getByTestId('analytics-shown')).queryByRole('button')).toBeNull()
    expect(within(screen.getByTestId('analytics-saved')).queryByRole('button')).toBeNull()
  })
})

describe('Tu propiedad más vista esta semana', () => {
  it('shows the property with its real photo, its week and how it ranked', () => {
    renderTab()
    const w = screen.getByTestId('analytics-most-viewed')
    expect(within(w).getByText('Tu propiedad más vista esta semana')).toBeTruthy()
    expect(within(w).getAllByText('Casa en Los Ejidos').length).toBeGreaterThan(0)
    expect(w.querySelector('img')!.getAttribute('src')).toContain('photo-a')
    expect(within(w).getByText('4 hab. · 240 m²')).toBeTruthy()
    expect(within(w).getByText('Se mostró 310 veces · 4 la guardaron · 3 tocaron WhatsApp')).toBeTruthy()
    expect(within(w).getByText('Fue la más abierta de tus 6 propiedades del 30 nov al 6 dic.')).toBeTruthy()
  })

  it('COMPARTIR SU ENLACE copies the property link where there is no share sheet', async () => {
    renderTab()
    fireEvent.click(screen.getByRole('button', { name: 'Compartir su enlace' }))
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(1))
    expect((copy.mock.calls[0] as unknown as [string])[0]).toMatch(/\/property\/a\?utm_source=share&utm_medium=web&utm_content=copy$/)
    expect(await screen.findByText('Enlace copiado.')).toBeTruthy()
  })

  it('is one compact line when nobody opened a property this week', () => {
    renderTab({ listings: [listing('a', 'Casa en Los Ejidos', 0, 5)] })
    const w = screen.getByTestId('analytics-most-viewed')
    expect(w.hasAttribute('data-compact-empty')).toBe(true)
    expect(within(w).getByText('Aún ninguna de tus propiedades se abrió esta semana.')).toBeTruthy()
  })
})

describe('Por propiedad', () => {
  it('ranks the five most opened, with their sum and the way to all of them', () => {
    const props = renderTab()
    const w = screen.getByTestId('analytics-by-property')
    expect(w.querySelector('h2')!.textContent).toContain('más abiertas')
    expect(within(w).getAllByRole('listitem').map((li) => li.querySelector('[data-value]')!.textContent)).toEqual(['64', '52', '41', '33', '27'])
    expect(within(w).getByText('Estas 5 suman 217 de las 420 veces que las abrieron.')).toBeTruthy()
    fireEvent.click(within(w).getByRole('button', { name: /Ver las 6/ }))
    expect(props.onSeeProperties).toHaveBeenCalled()
  })

  it('is left out with only one property: there is nothing to compare', () => {
    renderTab({ listings: [listing('a', 'Casa en Los Ejidos', 21, 64)] })
    expect(screen.queryByTestId('analytics-by-property')).toBeNull()
  })
})

describe('compact empty states', () => {
  it('WhatsApp that is not recorded yet and places with too few people are one line each', () => {
    renderTab({ block: block({ totals: { shown: 6200, seen: 420, contacts: 0, saved: 58, whatsapp: null }, places: { status: 'too-few', n: 1, min: 3, since: '2026-12-05', opens: { districts: {}, away: {}, other: 0, none: 420 } } }) })
    for (const id of ['analytics-whatsapp', 'analytics-places-card']) expect(screen.getByTestId(id).hasAttribute('data-compact-empty')).toBe(true)
    expect(screen.getByTestId('analytics-places-card').textContent).toContain('Aún no hay datos de lugar. Un distrito aparece cuando 3 personas o más las abren desde ahí.')
  })
})
