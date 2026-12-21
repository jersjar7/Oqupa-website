// @vitest-environment jsdom
// WEB-CARD (ADR-102, K20): the one listing card.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ListingCard from '../ListingCard'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import { isListingViewed, resetViewedListingsCache } from '@/lib/viewedListings'

vi.mock('@/components/lists/SaveButton', () => ({ default: ({ variant }: { variant?: string }) => <button aria-label="Guardar propiedad" data-variant={variant} /> }))

function renderCard(item = mapListing({ id: 'L1', urbanizacion: 'Los Ejidos', bedrooms: 4, bathrooms: 3, area: 240, photos: 3, amount: 182000 })) {
  return render(
    <MemoryRouter initialEntries={['/explorar']}>
      <Routes>
        <Route path="/explorar" element={<ListingCard item={item} />} />
        <Route path="/property/:id" element={<p>página de la propiedad</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ListingCard', () => {
  beforeEach(() => { localStorage.clear(); resetViewedListingsCache() })

  it('says what it is first: title and specs', () => {
    renderCard()
    expect(screen.getByTestId('card-title').textContent).toBe('Casa en Los Ejidos')
    expect(screen.getByTestId('card-specs').textContent).toBe('4 hab. · 3 baños · 240 m²')
  })
  it('bottom row: operation label, price and one VER button; no offerer or address line', () => {
    renderCard()
    expect(screen.getByTestId('card-operation').textContent).toBe('Venta')
    expect(screen.getByTestId('card-price').textContent).toBe('US$ 182,000')
    expect(screen.getAllByRole('link', { name: /^Ver / })).toHaveLength(1)
    expect(screen.getByText('Ver').closest('a')?.getAttribute('href')).toBe('/property/L1')
  })
  it('the price is green Roboto Serif', () => {
    renderCard()
    expect(screen.getByTestId('card-price').className).toMatch(/font-serif/)
    expect(screen.getByTestId('card-price').className).toMatch(/text-secondary/)
  })
  it('the heart is on the photo', () => {
    renderCard()
    const photo = screen.getByTestId('card-photos').parentElement!
    expect(within(photo).getByRole('button', { name: 'Guardar propiedad' }).getAttribute('data-variant')).toBe('photo')
  })
  it('dots: one per photo (at most five); a dot is a button and the first is current', () => {
    renderCard(mapListing({ photos: 8 }))
    const dots = within(screen.getByTestId('card-dots')).getAllByRole('button')
    expect(dots).toHaveLength(5)
    expect(dots[0]!.hasAttribute('data-active')).toBe(true)
  })
  it('one photo has no dots', () => {
    renderCard(mapListing({ photos: 1 }))
    expect(screen.queryByTestId('card-dots')).toBeNull()
  })
  it('scrolling the photos moves the current dot', () => {
    renderCard(mapListing({ photos: 3 }))
    const strip = screen.getByTestId('card-photos')
    Object.defineProperty(strip, 'clientWidth', { value: 300, configurable: true })
    strip.scrollLeft = 300
    fireEvent.scroll(strip)
    const dots = within(screen.getByTestId('card-dots')).getAllByRole('button')
    expect(dots[1]!.hasAttribute('data-active')).toBe(true)
  })
  it('tapping a dot does not open the listing', () => {
    renderCard(mapListing({ photos: 3 }))
    fireEvent.click(within(screen.getByTestId('card-dots')).getAllByRole('button')[1]!)
    expect(screen.queryByText('página de la propiedad')).toBeNull()
  })
  it('tags sit on the photo, never in the body', () => {
    renderCard(mapListing({ boosted: true, photos: 2 }))
    const tags = screen.getByTestId('card-tags')
    expect(tags.textContent).toMatch(/destacado/i)
    expect(tags.parentElement).toBe(screen.getByTestId('card-photos').parentElement)
  })
  it('VER opens the listing and the card remembers it as seen', () => {
    renderCard()
    fireEvent.click(screen.getByText('Ver'))
    expect(screen.getByText('página de la propiedad')).toBeDefined()
    expect(isListingViewed('L1')).toBe(true)
  })
  it('tapping the photo opens the listing too', () => {
    renderCard()
    fireEvent.click(screen.getByTestId('card-photos'))
    expect(screen.getByText('página de la propiedad')).toBeDefined()
  })
  it('a listing already opened says YA LA VISTE', () => {
    localStorage.setItem('oqupa:viewed-listings', JSON.stringify(['L1']))
    resetViewedListingsCache()
    renderCard(mapListing({ id: 'L1', publishedAt: new Date('2020-01-01') }))
    expect(screen.getByTestId('card-tags').textContent).toMatch(/ya la viste/i)
  })
  it('never narrower than 260 px', () => {
    renderCard()
    expect(screen.getByTestId('listing-card').className).toMatch(/min-w-\[260px\]/)
  })
  it('a rent shows its period beside the price', () => {
    renderCard(mapListing({ operation: 'alquiler', amount: 1800, currency: 'PEN' }))
    expect(screen.getByTestId('card-price').textContent).toBe('S/. 1,800/mes')
  })
})
