// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
// VAR-03: the phone page's small cards carry a heart; keep Firebase out of this file.
vi.mock('@/app/features/phoneListing/MiniListingCard', () => ({ default: () => null }))
vi.mock('@/app/features/phoneListing/phoneListing', () => ({ usePhoneListing: () => false, closedBadgeWord: () => null }))
import ListingClosed from '../ListingClosed'
import type { ListingWithProperty } from '@/types/explore'

function item(id: string, o: Partial<{ op: string; type: string; distrito: string; urb: string; exact: boolean; lat: number; lng: number; amount: number; boosted: boolean }> = {}): ListingWithProperty {
  return {
    listing: {
      id, status: 'active', operationType: o.op ?? 'venta', price: { amount: o.amount ?? 96000, currency: 'USD' },
      showExactLocation: o.exact ?? true, isBoosted: false, media: { propertyPhotoUrls: [] },
    } as never,
    property: {
      propertyType: o.type ?? 'casa', operationType: o.op ?? 'venta',
      specs: { bedroomCount: 3, totalAreaInSquareMeters: 160 },
      location: { distrito: o.distrito ?? 'Castilla', urbanizacion: o.urb ?? '', calle: 'Calle Secreta 123', latitude: o.lat ?? -5.2, longitude: o.lng ?? -80.62 },
      media: { photoKeys: [`property-photos/${id}/1.webp`], propertyPhotoUrls: [] },
    } as never,
  }
}

const SOLD = (() => {
  const s = item('sold1', { distrito: 'Miraflores', lat: -5.19, lng: -80.63 })
  ;(s.listing as { status: string }).status = 'sold'
  return s
})()

function show(candidates: ListingWithProperty[] | undefined, closed = SOLD) {
  return render(
    <MemoryRouter>
      <ListingClosed listing={closed.listing} property={closed.property} photoUrl="https://img/x.webp" candidates={candidates} />
    </MemoryRouter>,
  )
}

beforeEach(() => localStorage.clear())

describe('Ya se vendió (DISC-04, w-sold) — a sold link is never an empty page', () => {
  it('says it in words, with the status badge, the kind and the district', () => {
    show([])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Esta casa ya se vendió')
    expect(screen.getByRole('status').textContent).toContain('Vendido')
    expect(screen.getByText('Casa en Miraflores')).toBeTruthy()
  })

  it('a rented one says alquiló', () => {
    const r = item('r1', { op: 'alquiler', type: 'departamento' })
    ;(r.listing as { status: string }).status = 'rented'
    show([], r)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Este departamento ya se alquiló')
    expect(screen.getByRole('status').textContent).toContain('Alquilado')
  })

  it('VER PARECIDAS CERCA opens the map where this one was (its public point)', () => {
    show([])
    const link = screen.getByRole('link', { name: /ver parecidas cerca/i })
    expect(link.getAttribute('href')).toBe('/explorar')
    fireEvent.click(link)
    expect(JSON.parse(localStorage.getItem('oqupa-map-camera')!)).toEqual({ lat: -5.19, lng: -80.63, zoom: 15 })
  })

  it('lists up to 4 similar homes nearby, each a card linking to it, under "Parecidas en …"', () => {
    show([
      item('a', { distrito: 'Miraflores', urb: 'Urb. Miraflores', lat: -5.191 }),
      item('b', { distrito: 'Castilla', lat: -5.21 }),
      item('c', { op: 'alquiler' }),
    ])
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Parecidas en Miraflores y Castilla')
    const cards = screen.getAllByTestId('listing-tile')
    expect(cards).toHaveLength(2)
    expect(within(cards[0]!).getByRole('link').getAttribute('href')).toBe('/property/a')
    expect(cards[0]!.textContent).toContain('US$ 96,000')
    expect(cards[0]!.textContent).toContain('Urb. Miraflores, Miraflores')
  })

  it('a similar home that hides its address shows its district only — never the street', () => {
    show([item('h', { exact: false, urb: 'Urb. Oculta', distrito: 'Piura' })])
    const card = screen.getByTestId('listing-tile')
    expect(card.textContent).toContain('Piura')
    expect(card.textContent).not.toContain('Oculta')
    expect(card.textContent).not.toContain('Calle Secreta')
  })

  it('none nearby: no empty heading, the button still leads to the map', () => {
    show([])
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(screen.getByRole('link', { name: /ver parecidas cerca/i })).toBeTruthy()
  })

  it('while they load, nothing jumps: no heading yet', () => {
    show(undefined)
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  })
})
