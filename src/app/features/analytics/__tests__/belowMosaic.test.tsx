// @vitest-environment jsdom
// WEB-AN2 (ADR-102, boards w-s-an-3, w-s-an-cmp, w-s-an-one, m-w-s-an-4/5/cmp/one) — the three widgets below the mosaic,
// the month chip and the one-property state.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, OwnerListing } from '../types'
import { beforeCaption, compareChip, compareLine, previousRange } from '../mosaic'

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false }))
vi.mock('../components/DistrictMap', () => ({ default: () => <div /> }))
vi.mock('@/app/features/share/shareKit', () => ({ copyText: vi.fn(async () => true) }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { shareListing: vi.fn() } }))

import GeneralTab from '../components/GeneralTab'

const cells = Array.from({ length: 84 }, (_, i) => (i % 5 === 0 ? 0 : (i * 7) % 23))
const block = (over: Partial<Block> = {}): Block => ({
  from: '2026-12-07', to: '2027-01-05',
  totals: { shown: 6200, seen: 420, contacts: 44, saved: 58, whatsapp: 31 },
  previous: null,
  heat: { status: 'ok', n: 420, cells, best: { day: 6, slot: 10 } },
  sources: { status: 'ok', kind: 'via', n: 420, parts: { direct: 252, whatsapp: 48, whatsapp_estado: 14, ficha_qr: 12, google: 31, other: 39 } },
  places: { status: 'not-recorded' },
  marks: { status: 'ok', list: [], pricesSince: null, photosSince: null },
  ...over,
})
const listing = (id: string, seen7: number): OwnerListing => ({
  id, name: `Casa ${id}`, sub: 'Venta · 4 hab. · 240 m²', propertyType: 'casa', operationType: 'venta', status: 'active', district: null,
  publishedDay: null, daysPublished: null, photoCount: 5, photoKey: `p-${id}`, saves: 0,
  totals: { '7': { shown: 38, seen: seen7, contacts: 0, saved: 1, whatsapp: 0 }, '30': { shown: 90, seen: seen7, contacts: 0 }, '90': { shown: 90, seen: seen7, contacts: 0 } },
  seen: [], note: { kind: 'ok' },
})
const series = { start: '2026-12-07', shown: Array(30).fill(200), seen: Array(30).fill(14), contacts: Array(30).fill(0) }
const draw = (b: Block, listings: OwnerListing[] = [listing('a', 21), listing('b', 5)]) =>
  render(<MemoryRouter><GeneralTab block={b} series={series} period="30" countingSince="2026-11-05" onSeeMap={vi.fn()} onSeeProperties={vi.fn()} listings={listings} weekBlock={{ from: '2026-12-30', to: '2027-01-05' }} /></MemoryRouter>)

describe('De verla a escribirte', () => {
  it('draws all five real steps with their numbers, and the sentence', () => {
    draw(block())
    const f = screen.getByTestId('analytics-funnel')
    expect(within(f).getByText('De verla a escribirte · estos 30 días')).toBeTruthy()
    const rows = within(f).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('span')!.textContent)).toEqual(['Se mostraron', 'Las abrieron', 'Las guardaron', 'Pidieron tu número', 'Tocaron WhatsApp'])
    expect(rows.map((r) => r.querySelector('[data-value]')!.textContent)).toEqual(['6,200', '420', '58', '44', '31'])
    expect(within(f).getByText('70 % de quienes pidieron tu número')).toBeTruthy()
    expect(within(f).getByText('De las 6,200 veces que se mostraron, 31 tocaron WhatsApp para escribirte.')).toBeTruthy()
  })
  it('a small account says nobody yet, with an empty bar', () => {
    draw(block({ totals: { shown: 71, seen: 7, contacts: 0, saved: 1, whatsapp: 0 }, whatsappFrom: '2026-12-12' }))
    const f = screen.getByTestId('analytics-funnel')
    expect(within(f).getByText('Nadie todavía')).toBeTruthy()
    expect(within(f).getByText('Contamos desde el 12 dic')).toBeTruthy()
    expect(within(f).getByText('De las 71 veces que se mostraron, las abrieron 7 y 1 terminó en Guardados.')).toBeTruthy()
  })
})

describe('A qué hora las abren', () => {
  it('a 7 by 12 grid, the Menos / Más key and the best time', () => {
    draw(block())
    const h = screen.getByTestId('analytics-heat')
    expect(within(h).getAllByRole('cell')).toHaveLength(84)
    expect(within(h).getByText('Menos')).toBeTruthy()
    expect(within(h).getByText('Más')).toBeTruthy()
    expect(within(h).getByText(/^Más interés los domingos de 8 a 10 p\. m\.: buen momento para compartir tu anuncio\.$/)).toBeTruthy()
  })
  it('too few opens is one compact line', () => {
    draw(block({ heat: { status: 'too-few', n: 7, min: 20 } }))
    expect(screen.getByTestId('analytics-heat').hasAttribute('data-compact-empty')).toBe(true)
  })
})

describe('Cómo llegaron', () => {
  it('the rows add up, with the plain sentence', () => {
    draw(block())
    const s = screen.getByTestId('analytics-sources')
    const nums = within(s).getAllByRole('listitem').map((r) => r.querySelector('[data-value]')!.textContent)
    expect(nums).toEqual(['252', '74', '31', '39', '24'])
    expect(within(s).getByText('6 de cada 10 llegaron desde el mapa o las listas de Oqupa; 74, por un enlace compartido.')).toBeTruthy()
  })
  it('too few arrivals is one compact line', () => {
    draw(block({ sources: { status: 'too-few', n: 7, min: 10 } }))
    expect(screen.getByTestId('analytics-sources').hasAttribute('data-compact-empty')).toBe(true)
  })
})

describe('the month chip', () => {
  const prev = { shown: 5000, seen: 420, contacts: 0, saved: 0, whatsapp: null }
  it('maths: +18 %, grey down, nothing at 0 %, the period before, the plain sentence', () => {
    expect(compareChip(495, 420)).toEqual({ text: '+18 %', up: true })
    expect(compareChip(380, 420)).toEqual({ text: '−10 %', up: false })
    expect(compareChip(420, 420)).toBeNull()
    expect(compareChip(5, 0)).toBeNull()
    expect(previousRange('2026-12-07', '2027-01-05')).toEqual({ from: '2026-11-07', to: '2026-12-06' })
    expect(beforeCaption('2026-12-07', '2027-01-05', 420)).toBe('Antes, del 7 nov al 6 dic, las abrieron 420 veces.')
    expect(compareLine(Array(30).fill({ day: 'x', seen: 0 }), 495, 420, '30')).toBe('Unas 17 al día: 75 más que en los 30 días anteriores.')
  })
  it('shows the green chip beside the number and the caption', () => {
    draw(block({ totals: { shown: 6200, seen: 495, contacts: 44, saved: 58, whatsapp: 31 }, previous: prev }))
    const chip = screen.getByTestId('compare-chip')
    expect(chip.textContent).toBe('+18 %')
    expect(chip.getAttribute('data-direction')).toBe('up')
    expect(screen.getByTestId('compare-caption').textContent).toBe('Antes, del 7 nov al 6 dic, las abrieron 420 veces.')
    expect(screen.queryByTestId('no-compare')).toBeNull()
  })
  it('a lower month is a neutral pill, never red', () => {
    draw(block({ totals: { shown: 6200, seen: 380, contacts: 44, saved: 58, whatsapp: 31 }, previous: prev }))
    const chip = screen.getByTestId('compare-chip')
    expect(chip.getAttribute('data-direction')).toBe('down')
    expect(chip.className).not.toMatch(/red|alert|error/)
  })
  it('no chip without a period before', () => {
    draw(block())
    expect(screen.queryByTestId('compare-chip')).toBeNull()
  })
})

describe('only one property opened this week', () => {
  it('says it was the only one of the N', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => listing(id, i === 0 ? 7 : 0))
    draw(block(), many)
    expect(within(screen.getByTestId('analytics-most-viewed')).getByText('Fue la única de tus 7 propiedades que alguien abrió del 30 dic al 5 ene.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Compartir su enlace' })).toBeTruthy()
  })
})
