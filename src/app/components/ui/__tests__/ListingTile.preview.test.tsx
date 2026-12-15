// @vitest-environment jsdom
// PUB-08: "Así la verán" — the card as a picture, not a link.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ListingTile from '../ListingTile'

describe('ListingTile preview', () => {
  it('is not a link and shows the NUEVO badge and Dueño directo', () => {
    const { container } = render(
      <MemoryRouter>
        <ListingTile
          listing={{ href: '#', price: 'S/ 1,400 al mes', operation: 'alquiler', typeLabel: 'Departamento', address: 'Av. Grau 425, Piura' }}
          preview={{ badge: 'Nuevo', byLine: 'Dueño directo' }}
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('a')).toBeNull()
    expect(screen.getByText('Nuevo')).toBeTruthy()
    expect(screen.getByText('Dueño directo')).toBeTruthy()
    expect(screen.getByText('S/ 1,400 al mes')).toBeTruthy()
  })
})
