// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
// VAR-03: the page may carry the tab bar (switch phoneListing, off here); keep Firebase out of this file.
vi.mock('@/app/features/phoneListing/phoneListing', () => ({ usePhoneListing: () => false }))
vi.mock('@/app/components/shell/PublicTabBar', () => ({ default: () => null }))

import ListingGone from '../ListingGone'

/**
 * GAP-01 (concept A26 w-gone, L31 m-w-notfound): a link to a listing that is
 * no longer on Oqupa — the app's words (B32), and one way on: the map.
 */
describe('a link to a listing that is gone (w-gone)', () => {
  it('says so in the drawn words, as the page heading', () => {
    render(<MemoryRouter><ListingGone /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Esta propiedad ya no está en Oqupa')
    expect(screen.getByText('Hay otras parecidas en el mapa.')).toBeTruthy()
  })

  it('has one way on, VER EL MAPA, to Explorar', () => {
    render(<MemoryRouter><ListingGone /></MemoryRouter>)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0]!.textContent).toMatch(/ver el mapa/i)
    expect(links[0]!.getAttribute('href')).toBe('/explorar')
  })

  it('never the old words', () => {
    render(<MemoryRouter><ListingGone /></MemoryRouter>)
    expect(document.body.textContent).not.toContain('ya no está publicada')
    expect(document.body.textContent).not.toContain('Ver propiedades disponibles')
  })
})
