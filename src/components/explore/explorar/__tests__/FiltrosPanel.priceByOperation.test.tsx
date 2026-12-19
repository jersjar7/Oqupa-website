// @vitest-environment jsdom
// FIX-O-w (concept batch O: A2 w-x-filters, A3 w-x-filters-rent, L9
// m-w-filters, L10 m-w-filters-rent; switch webMapAllDefault): with «Todas»,
// Precio is only the hint line; Alquilar is «Precio al mes» in soles; Comprar
// is dollars; the separate dollars/soles switch is gone.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import FiltrosPanel from '../FiltrosPanel'
import { filterListings } from '@/hooks/useMapFilters'
import { keepOperation } from '@/lib/map/mapAll'
import { priceThatApplies } from '@/lib/map/priceByOperation'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = { operationType: null, rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null, priceCurrency: 'USD', bedroomsMin: null, publishedBy: null }
const items = [
  mapListing({ id: 'v1', type: 'casa', operation: 'venta', amount: 150000 }),
  mapListing({ id: 'v2', type: 'casa', operation: 'venta', amount: 320000 }),
  mapListing({ id: 'a1', type: 'casa', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 1800 }),
  mapListing({ id: 'a2', type: 'casa', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 3500 }),
]
const countFor = (d: MapFilters) => filterListings(keepOperation(items, d.operationType), priceThatApplies(d), 3.7).length

function setup(start: Partial<MapFilters> = {}, variant: 'window' | 'sheet' = 'window', allOperations = true) {
  const onApply = vi.fn()
  render(<FiltrosPanel variant={variant} allOperations={allOperations} filters={{ ...base, ...start }} countFor={countFor} onApply={onApply} onClose={() => {}} />)
  return { onApply }
}
const op = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Operación' })).getByRole('button', { name }))
const HINT = 'Elige Comprar o Alquilar para filtrar por precio.'
const type = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } })

describe('FiltrosPanel — Precio follows Operación (webMapAllDefault)', () => {
  for (const variant of ['window', 'sheet'] as const) {
    it(`${variant}: «Todas» shows the hint line and no price boxes`, () => {
      setup({}, variant)
      expect(screen.getByRole('heading', { name: 'Precio' })).toBeTruthy()
      expect(screen.getByText(HINT)).toBeTruthy()
      expect(screen.queryByLabelText('Desde')).toBeNull()
      expect(screen.queryByLabelText('Hasta')).toBeNull()
      expect(screen.queryByRole('radiogroup', { name: 'Moneda del precio' })).toBeNull()
    })
  }
  it('the hint is ink, not grey (batch O breaker)', () => {
    setup()
    expect(screen.getByText(HINT).className).toMatch(/text-ink(\s|$)/)
  })
  it('Alquilar: «Precio al mes», Desde and Hasta in soles, and they filter rentals', () => {
    const { onApply } = setup()
    op('Alquilar')
    expect(screen.getByRole('heading', { name: 'Precio al mes' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Moneda del precio' })).toBeNull()
    expect(screen.queryByText(HINT)).toBeNull()
    expect(screen.getAllByText('S/')).toHaveLength(2)
    expect(screen.queryByText('US$')).toBeNull()
    type('Hasta', '2500')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'alquiler', priceMax: 2500, priceCurrency: 'PEN' }))
  })
  it('Comprar: «Precio» in dollars, as before', () => {
    const { onApply } = setup()
    op('Comprar')
    expect(screen.getByRole('heading', { name: 'Precio' })).toBeTruthy()
    expect(screen.getAllByText('US$')).toHaveLength(2)
    expect(screen.queryByRole('radiogroup', { name: 'Moneda del precio' })).toBeNull()
    type('Desde', '200000')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'venta', priceMin: 200000, priceCurrency: 'USD' }))
  })
  it('switching kinds clears a price that no longer applies — boxes and draft', () => {
    const { onApply } = setup({ operationType: 'alquiler', priceMin: 800, priceMax: 2500, priceCurrency: 'PEN' })
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('800')
    op('Comprar')
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('')
    op('Alquilar')
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('')
    op('Todas')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 4 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: null, priceMin: null, priceMax: null }))
  })
  it('«Todas» filters nothing by price, and a stale price is not applied', () => {
    const { onApply } = setup({ priceMin: 1000000 })
    fireEvent.click(screen.getByRole('button', { name: 'Ver 4 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: null, priceMin: null, priceMax: null }))
  })
  it('Limpiar from Alquilar with a price: back to the hint; a later Comprar price is in dollars', () => {
    const { onApply } = setup({ operationType: 'alquiler', priceMin: 800, priceCurrency: 'PEN' })
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(screen.getByText(HINT)).toBeTruthy()
    op('Comprar')
    expect(screen.getAllByText('US$')).toHaveLength(2)
    type('Desde', '200000')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'venta', priceMin: 200000, priceCurrency: 'USD' }))
  })
  it('switch off: the dollars/soles switch stays, as before', () => {
    setup({ operationType: 'venta' }, 'window', false)
    expect(screen.getByRole('radiogroup', { name: 'Moneda del precio' })).toBeTruthy()
    expect(screen.getByLabelText('Desde')).toBeTruthy()
    expect(screen.queryByText(HINT)).toBeNull()
  })
})
