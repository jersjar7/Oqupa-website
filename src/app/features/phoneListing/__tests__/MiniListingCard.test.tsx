// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button>corazón</button> }))
import MiniListingCard from '../MiniListingCard'

describe('the sold page\'s small horizontal card (m-w-sold)', () => {
  it('price, «Casa · 4 hab. · 160 m²», the place, a heart, and a link to the listing', () => {
    render(<MemoryRouter><MiniListingCard id="x1" tile={{ href: '/property/x1', price: 'US$ 96,000', typeLabel: 'Casa', bedrooms: 4, areaM2: 160, address: 'Miraflores' }} /></MemoryRouter>)
    expect(screen.getByText('US$ 96,000')).toBeTruthy()
    expect(screen.getByText('Casa · 4 hab. · 160 m²')).toBeTruthy()
    expect(screen.getByText('Miraflores')).toBeTruthy()
    expect(screen.getByText('corazón')).toBeTruthy()
    expect(screen.getByRole('link').getAttribute('href')).toBe('/property/x1')
  })
})
