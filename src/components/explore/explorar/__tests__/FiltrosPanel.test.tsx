// @vitest-environment jsdom
// DISC-02 — the Filtros window (w-x-filters): a draft until "Ver N
// propiedades", whose count is what this part of the map keeps; Limpiar
// clears; Esc and × close without applying.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import FiltrosPanel from '../FiltrosPanel'
import { filterListings } from '@/hooks/useMapFilters'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = { operationType: 'venta', rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null, priceCurrency: 'USD', bedroomsMin: null, publishedBy: null }
const items = [
  mapListing({ id: 'casa3', type: 'casa', bedrooms: 3, amount: 120000 }),
  mapListing({ id: 'casa1', type: 'casa', bedrooms: 1, amount: 60000 }),
  mapListing({ id: 'depa2', type: 'departamento', bedrooms: 2, amount: 90000 }),
  mapListing({ id: 'terreno', type: 'terreno', amount: 40000 }),
]
const countFor = (d: MapFilters) => filterListings(items, d).length

function setup(start: Partial<MapFilters> = {}) {
  const onApply = vi.fn()
  const onClose = vi.fn()
  render(<FiltrosPanel variant="window" filters={{ ...base, ...start }} countFor={countFor} onApply={onApply} onClose={onClose} />)
  return { onApply, onClose }
}

describe('FiltrosPanel', () => {
  it('Tipo, Precio, Habitaciones and Publicado por; the button counts what the map keeps', () => {
    setup()
    for (const h of ['Tipo', 'Precio', 'Habitaciones', 'Publicado por']) expect(screen.getByRole('heading', { name: h })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Plazo' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ver 4 propiedades' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Casa' }))
    expect(screen.getByRole('button', { name: 'Ver 2 propiedades' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '3+' }))
    expect(screen.getByRole('button', { name: 'Ver 1 propiedad' })).toBeTruthy()
  })
  it('nothing applies until the button; then the whole draft does', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Departamento' }))
    fireEvent.click(screen.getByRole('button', { name: 'Dueño directo' }))
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /^Ver / }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ propertyTypes: ['departamento'], publishedBy: 'dueno' }))
  })
  it('the price, typed in dollars or soles', () => {
    const { onApply } = setup()
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '100000' } })
    expect(screen.getByRole('button', { name: 'Ver 3 propiedades' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'S/' }))
    // S/ 100,000 is about US$ 27,000: nothing here costs that little.
    fireEvent.click(screen.getByRole('button', { name: 'Ninguna propiedad aquí' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ priceMax: 100000, priceCurrency: 'PEN' }))
  })
  it('a minimum above the maximum says the price is not used', () => {
    setup({ priceMin: 200000, priceMax: 100000 })
    expect(screen.getByRole('status').textContent).toMatch(/no se está usando/)
  })
  it('Limpiar clears the draft, the price boxes too', () => {
    const { onApply } = setup({ propertyTypes: ['casa'], bedroomsMin: 3, publishedBy: 'asesores', priceMin: 50000 })
    expect(screen.getByLabelText('Desde')).toHaveProperty('value', '50,000')
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(screen.getByLabelText('Desde')).toHaveProperty('value', '')
    fireEvent.click(screen.getByRole('button', { name: /^Ver / }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ propertyTypes: [], bedroomsMin: null, publishedBy: null, priceMin: null }))
  })
  it('Alquiler adds the plazo, and a plazo keeps only its types', () => {
    const { onApply } = setup({ operationType: 'alquiler', propertyTypes: ['hospedaje', 'casa'] })
    expect(screen.getByRole('heading', { name: 'Plazo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Largo plazo' }))
    fireEvent.click(screen.getByRole('button', { name: /^Ver |Ninguna/ }))
    expect(onApply.mock.calls[0]![0].propertyTypes).not.toContain('hospedaje')
  })
  it('× and Esc close without applying', () => {
    const { onApply, onClose } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar filtros' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(onApply).not.toHaveBeenCalled()
  })
})
