// FIX-O-w (ADR-100; concept batch O: A2 w-x-filters, A3 w-x-filters-rent, L9
// m-w-filters, L10 m-w-filters-rent): sales are priced in dollars and rents in
// soles a month, so one range cannot cover both. With «Todas» there is no
// price; Comprar types dollars; Alquilar types «Precio al mes» in soles.
import { describe, it, expect } from 'vitest'
import { PRICE_WORDS, currencyFor, priceThatApplies, withOperation } from '../priceByOperation'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = { operationType: null, rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null, priceCurrency: 'USD', bedroomsMin: null, publishedBy: null }

describe('priceByOperation', () => {
  it('the final words (batch O), here and nowhere else', () => {
    expect(PRICE_WORDS).toEqual({
      price: 'Precio',
      perMonth: 'Precio al mes',
      hint: 'Elige Comprar o Alquilar para filtrar por precio.',
    })
  })
  it('Comprar is dollars, Alquilar is soles', () => {
    expect(currencyFor('venta')).toBe('USD')
    expect(currencyFor('alquiler')).toBe('PEN')
    expect(currencyFor(null)).toBe('USD')
  })
  it('choosing another kind clears a price that no longer applies and sets its currency', () => {
    const rent: MapFilters = { ...base, operationType: 'alquiler', priceMin: 800, priceMax: 2500, priceCurrency: 'PEN', propertyTypes: ['casa'] }
    const sale = withOperation(rent, 'venta')
    expect(sale).toMatchObject({ operationType: 'venta', priceMin: null, priceMax: null, priceCurrency: 'USD', propertyTypes: ['casa'] })
    expect(withOperation(rent, null)).toMatchObject({ operationType: null, priceMin: null, priceMax: null })
    expect(withOperation({ ...base, operationType: null }, 'alquiler')).toMatchObject({ operationType: 'alquiler', priceCurrency: 'PEN' })
  })
  it('the same kind again keeps the price', () => {
    const rent: MapFilters = { ...base, operationType: 'alquiler', priceMin: 800, priceMax: null, priceCurrency: 'PEN' }
    expect(withOperation(rent, 'alquiler')).toEqual(rent)
  })
  it('with «Todas», nothing is filtered by price, whatever was left behind', () => {
    const stale: MapFilters = { ...base, operationType: null, priceMin: 100, priceMax: 200 }
    expect(priceThatApplies(stale)).toMatchObject({ priceMin: null, priceMax: null })
    const sale: MapFilters = { ...base, operationType: 'venta', priceMin: 100000 }
    expect(priceThatApplies(sale)).toBe(sale)
  })
  it('a price typed in the wrong currency for its kind is read in the right one', () => {
    // Only a price typed before the switch could be in the wrong currency; it is read as typed for its kind.
    expect(priceThatApplies({ ...base, operationType: 'alquiler', priceMin: 800, priceCurrency: 'USD' })).toMatchObject({ priceCurrency: 'PEN' })
  })
})
