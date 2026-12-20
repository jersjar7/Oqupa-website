// @vitest-environment jsdom
//
// UI-03b listing card (board b-w-card): the card in the list beside the map,
// in Guardados and on agency pages. A new component — the live dashboard
// ListingCard and the explore cards are not touched.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import ListingTile, { ListingTileSkeleton, listingFacts, type ListingTileData } from '../ListingTile'

afterEach(cleanup)

const casa: ListingTileData = {
  href: '/propiedad/abc',
  photoUrl: 'https://example.com/h15.jpg',
  price: 'US$ 96,000',
  operation: 'venta',
  typeLabel: 'Casa',
  bedrooms: 3,
  areaM2: 160,
  address: 'Urb. Miraflores, Castilla',
}

describe('listingFacts', () => {
  it('reads type · bedrooms · m²', () => {
    expect(listingFacts(casa)).toBe('Casa · 3 hab. · 160 m²')
  })
  it('shows 0 bedrooms as "0 hab." — never Monoambiente (ADR-053)', () => {
    expect(listingFacts({ ...casa, bedrooms: 0 })).toBe('Casa · 0 hab. · 160 m²')
  })
  it('leaves out what a terreno does not have', () => {
    expect(listingFacts({ ...casa, typeLabel: 'Terreno', bedrooms: undefined, areaM2: 300 })).toBe('Terreno · 300 m²')
  })
})

describe('ListingTile', () => {
  it('the whole card is one link to the listing', () => {
    render(<ListingTile listing={casa} />)
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/propiedad/abc')
    expect(link.textContent).toContain('US$ 96,000')
    expect(link.textContent).toContain('Casa · 3 hab. · 160 m²')
    expect(link.textContent).toContain('Urb. Miraflores, Castilla')
    expect(link.textContent).toMatch(/Venta/)
  })

  it('price is ink Gotham Bold, as on dense list cards — never orange, never serif', () => {
    render(<ListingTile listing={casa} />)
    const price = screen.getByText('US$ 96,000')
    expect(price.className).toMatch(/\btext-ink\b/)
    expect(price.className).toMatch(/\bfont-sans\b/)
    expect(price.className).toMatch(/\bfont-bold\b/)
    expect(price.className).not.toMatch(/text-primary\b|orange|font-semibold/)
  })

  it('the heart is a separate button: it toggles and never opens the listing', () => {
    const onToggleSave = vi.fn()
    const onOpen = vi.fn()
    render(<ListingTile listing={casa} onToggleSave={onToggleSave} />)
    const link = screen.getByRole('link')
    link.addEventListener('click', onOpen)
    const heart = screen.getByRole('button', { name: 'Guardar' })
    expect(link.contains(heart)).toBe(false)
    expect(heart.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(heart)
    expect(onToggleSave).toHaveBeenCalledWith(true)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('saved: the heart is filled and says so', () => {
    const onToggleSave = vi.fn()
    render(<ListingTile listing={casa} saved onToggleSave={onToggleSave} />)
    const heart = screen.getByRole('button', { name: 'Guardar' })
    expect(heart.getAttribute('aria-pressed')).toBe('true')
    expect(heart.querySelector('svg')!.getAttribute('class')).toMatch(/fill-error/)
    fireEvent.click(heart)
    expect(onToggleSave).toHaveBeenCalledWith(false)
  })

  it('no heart when the caller gives no save handler', () => {
    render(<ListingTile listing={casa} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('Destacado is the ink-on-amber DESTACADO badge, nothing louder', () => {
    render(<ListingTile listing={{ ...casa, destacado: true }} />)
    const badge = screen.getByText('DESTACADO')
    expect(badge.className).toMatch(/\bbg-boost\b/)
    expect(badge.className).toMatch(/\btext-ink\b/)
  })

  it('photo did not load: an icon in its place, everything else still shows', () => {
    render(<ListingTile listing={casa} />)
    const img = screen.getByRole('link').querySelector('img')!
    fireEvent.error(img)
    expect(screen.getByRole('link').querySelector('img')).toBeNull()
    expect(screen.getByTestId('photo-missing')).toBeTruthy()
    expect(screen.getByText('US$ 96,000')).toBeTruthy()
  })

  it('no photo at all draws the same missing-photo look', () => {
    render(<ListingTile listing={{ ...casa, photoUrl: undefined }} />)
    expect(screen.getByTestId('photo-missing')).toBeTruthy()
  })

  it('sold: greyed photo, the closed word badge in ink, never red', () => {
    render(<ListingTile listing={casa} closedLabel="Vendida" />)
    const badge = screen.getByText('Vendida')
    expect(badge.className).toMatch(/\bbg-ink\b/)
    expect(badge.className).toMatch(/\buppercase\b/)
    expect(badge.className).not.toMatch(/error|red/)
    expect(screen.getByText('US$ 96,000').className).toMatch(/text-ink-secondary/)
    expect(screen.getByRole('link').querySelector('img')!.className).toMatch(/grayscale/)
  })

  it('hover tells the caller (so the map darkens its pin)', () => {
    const onHoverChange = vi.fn()
    render(<ListingTile listing={casa} onHoverChange={onHoverChange} />)
    const card = screen.getByTestId('listing-tile')
    fireEvent.mouseEnter(card)
    expect(onHoverChange).toHaveBeenLastCalledWith(true)
    fireEvent.mouseLeave(card)
    expect(onHoverChange).toHaveBeenLastCalledWith(false)
  })

  it('the hover lift and keyboard ring are drawn with the demo prop', () => {
    const { rerender } = render(<ListingTile listing={casa} demo="hover" />)
    expect(screen.getByTestId('listing-tile').getAttribute('data-demo')).toBe('hover')
    rerender(<ListingTile listing={casa} demo="focus" />)
    expect(screen.getByRole('link').getAttribute('data-demo')).toBe('focus')
  })

  it('Alquiler reads Alquiler', () => {
    render(<ListingTile listing={{ ...casa, operation: 'alquiler', price: 'S/ 1,800 al mes' }} />)
    expect(screen.getByRole('link').textContent).toMatch(/Alquiler/)
  })

  it('uses tokens only: no stock Tailwind colours, no hex, no semibold', () => {
    const { container } = render(<><ListingTile listing={{ ...casa, destacado: true }} saved onToggleSave={() => {}} /><ListingTile listing={casa} closedLabel="Vendida" /><ListingTileSkeleton /></>)
    const html = container.innerHTML
    expect(html).not.toMatch(/(?:bg|text|border|ring)-(?:gray|red|green|amber|blue|yellow|slate|zinc|neutral|stone)-\d/)
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
    expect(html).not.toMatch(/font-semibold/)
  })
})

describe('ListingTileSkeleton', () => {
  it('is hidden from screen readers and has the card shape', () => {
    render(<ListingTileSkeleton />)
    const sk = screen.getByTestId('listing-tile-skeleton')
    expect(sk.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('ListingTile on a slow network (VAR-01, m-w-slow-ios)', () => {
  const withRef: ListingTileData = { ...casa, photoUrl: 'https://example.com/h15.jpg', photoRef: 'property-photos/a/1.webp', placeholderUrl: 'data:image/webp;base64,AAAA' }

  it('shows its blurred preview, not a flat grey box, until the photo is in', () => {
    const { container } = render(<ListingTile listing={withRef} />)
    const box = container.querySelector('[data-photo-state]')!
    expect(box.getAttribute('data-photo-state')).toBe('blurred')
    const preview = container.querySelector('img[aria-hidden="true"]') as HTMLImageElement
    expect(preview.getAttribute('src')).toBe('data:image/webp;base64,AAAA')
    expect(preview.className).toContain('blur-')
    fireEvent.load(container.querySelector('img:not([aria-hidden])')!)
    expect(box.getAttribute('data-photo-state')).toBe('loaded')
  })

  it('the first card says «Tu conexión está lenta» once the photo takes too long', async () => {
    vi.useFakeTimers()
    const { act } = await import('@testing-library/react')
    render(<ListingTile listing={withRef} announceSlow />)
    expect(screen.queryByText(/Tu conexión está lenta/)).toBeNull()
    act(() => { vi.advanceTimersByTime(1600) })
    expect(screen.getByText(/Tu conexión está lenta/)).toBeTruthy()
    vi.useRealTimers()
  })

  it('a photo that fails still shows the missing-photo mark', () => {
    const { container } = render(<ListingTile listing={withRef} />)
    fireEvent.error(container.querySelector('img:not([aria-hidden])')!)
    expect(screen.getByTestId('photo-missing')).toBeTruthy()
  })
})
