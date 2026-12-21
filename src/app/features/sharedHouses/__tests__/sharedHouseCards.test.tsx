// @vitest-environment jsdom
// DISC-37 — a shared house on Explorar: the list card (w-home, m-w-list-ios),
// the pin (w-pinsel: one pin, the cheapest price) and the card a pin opens
// (w-pinsel, m-w-pinsel) say «Desde …» and «Lo ofrecen N». A listing that is
// not a shared house reads exactly as before.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import ListingTile from '@/app/components/ui/ListingTile'
import { MemoryRouter } from 'react-router-dom'
import ListingCard from '@/components/listing/ListingCard'
import { explorarTile } from '@/lib/map/explorar'
import { pinLabelFor } from '@/lib/map/pinLabel'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { ListingWithProperty } from '@/types/explore'

vi.mock('@/components/lists/SaveButton', () => ({ default: () => null }))
afterEach(cleanup)

const shared = (o: Parameters<typeof mapListing>[0] = {}, count = 3, min: { amount: number; currency: 'USD' | 'PEN' } = { amount: 182000, currency: 'USD' }): ListingWithProperty => ({
  ...mapListing({ amount: 185000, photos: 1, ...o }),
  house: { id: 'h1', count, minPrice: min, newestAt: 1 },
})

describe('the list card', () => {
  it('«Desde» the cheapest price and «Lo ofrecen 3» on the photo', () => {
    const t = explorarTile(shared())
    expect(t.price).toBe('Desde US$ 182,000')
    expect(t.offeredBy).toBe(3)
    render(<ListingTile listing={t} />)
    expect(screen.getByText('Desde US$ 182,000')).toBeDefined()
    expect(screen.getByText('Lo ofrecen 3')).toBeDefined()
  })

  it('a rental keeps its period', () => {
    const t = explorarTile(shared({ operation: 'alquiler', rental: 'longTerm' }, 2, { amount: 1500, currency: 'PEN' }))
    expect(t.price).toBe('Desde S/. 1,500 /mes')
  })

  it('no priced offer: the offer\'s own price, without «Desde»', () => {
    const item = { ...mapListing({ amount: 185000 }), house: { id: 'h1', count: 2, minPrice: null, newestAt: 1 } }
    expect(explorarTile(item).price).toBe('US$ 185,000')
    expect(explorarTile(item).offeredBy).toBe(2)
  })

  it('not a shared house: as before, no badge', () => {
    const t = explorarTile(mapListing({ amount: 185000, photos: 1 }))
    expect(t.price).toBe('US$ 185,000')
    expect(t.offeredBy).toBeUndefined()
    render(<ListingTile listing={t} />)
    expect(screen.queryByText(/Lo ofrecen/)).toBeNull()
  })
})

describe('the pin', () => {
  it('one pin at the cheapest price, in its own currency', () => {
    expect(pinLabelFor(shared()).priceLine).toBe('US$ 182 mil')
    expect(pinLabelFor(shared({ operation: 'alquiler' }, 2, { amount: 1500, currency: 'PEN' })).priceLine).toBe('S/. 1,500 al mes')
  })
  it('not a shared house: its own price', () => {
    expect(pinLabelFor(mapListing({ amount: 185000 })).priceLine).toBe('US$ 185 mil')
  })
})

describe('the card a pin opens', () => {
  it('«Desde» and «Lo ofrecen 2»', () => {
    render(<MemoryRouter><ListingCard item={shared({}, 2)} /></MemoryRouter>)
    expect(screen.getByText('Venta · Desde')).toBeDefined()
    expect(screen.getByText('US$ 182,000')).toBeDefined()
    expect(screen.getByText('Lo ofrecen 2')).toBeDefined()
  })
  it('not a shared house: as before', () => {
    render(<MemoryRouter><ListingCard item={mapListing({ amount: 98000 })} /></MemoryRouter>)
    expect(screen.getByText('US$ 98,000')).toBeDefined()
    expect(screen.queryByText(/Lo ofrecen/)).toBeNull()
  })
})
