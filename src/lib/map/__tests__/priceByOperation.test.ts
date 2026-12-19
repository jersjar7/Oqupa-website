// FIX-O-w (ADR-100; concept batch O: A2 w-x-filters, A3 w-x-filters-rent, L9
// m-w-filters, L10 m-w-filters-rent): sales are priced in dollars and rents in
// soles a month, so one range cannot cover both. With «Todas» there is no
// price; Comprar types dollars; Alquilar types «Precio al mes» in soles.
import { describe, it, expect } from 'vitest'
import { PRICE_WORDS, currencyFor, priceHeading, priceHint, priceThatApplies, withDuration, withOperation } from '../priceByOperation'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = { operationType: null, rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null, priceCurrency: 'USD', bedroomsMin: null, publishedBy: null }

describe('priceByOperation', () => {
  it('the final words (batch O), here and nowhere else', () => {
    expect(PRICE_WORDS).toEqual({
      price: 'Precio',
      perMonth: 'Precio al mes',
      hint: 'Elige Comprar o Alquilar para filtrar por precio.',
      perNight: 'Precio por noche',
      pickPlazo: 'Elige un plazo para filtrar por precio.',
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
  it('Largo plazo keeps its monthly price', () => {
    const rent: MapFilters = { ...base, operationType: 'alquiler', rentalDurationType: 'longTerm', priceMin: 800, priceMax: null, priceCurrency: 'PEN' }
    expect(priceThatApplies(rent)).toBe(rent)
  })
  it('with «Todas», nothing is filtered by price, whatever was left behind', () => {
    const stale: MapFilters = { ...base, operationType: null, priceMin: 100, priceMax: 200 }
    expect(priceThatApplies(stale)).toMatchObject({ priceMin: null, priceMax: null })
    const sale: MapFilters = { ...base, operationType: 'venta', priceMin: 100000 }
    expect(priceThatApplies(sale)).toBe(sale)
  })
  it('a price typed in the wrong currency for its kind is read in the right one', () => {
    // Only a price typed before the switch could be in the wrong currency; it is read as typed for its kind.
    expect(priceThatApplies({ ...base, operationType: 'alquiler', rentalDurationType: 'longTerm', priceMin: 800, priceCurrency: 'USD' })).toMatchObject({ priceCurrency: 'PEN', priceMin: 800 })
  })
})

// FIX-P-w (concept batch P: A3 w-x-filters-rent, A4 w-x-filters-rent-any, A5
// w-x-filters-rent-short, L10–L12): short stays are priced by the night, so
// Alquilar's price follows the Plazo — none with «Todos», a month with Largo
// plazo, a night with Corto plazo, all in soles.
describe('priceByOperation — the Plazo under Alquilar (batch P)', () => {
  const rent = (r: MapFilters['rentalDurationType'], extra: Partial<MapFilters> = {}): MapFilters =>
    ({ ...base, operationType: 'alquiler', rentalDurationType: r, priceCurrency: 'PEN', ...extra })
  it('the heading follows the kind and the Plazo', () => {
    expect(priceHeading(base)).toBe('Precio')
    expect(priceHeading({ ...base, operationType: 'venta' })).toBe('Precio')
    expect(priceHeading(rent(null))).toBe('Precio')
    expect(priceHeading(rent('longTerm'))).toBe('Precio al mes')
    expect(priceHeading(rent('shortTerm'))).toBe('Precio por noche')
  })
  it('the hint instead of the boxes: «Todas», and Alquilar with Plazo «Todos»', () => {
    expect(priceHint(base)).toBe('Elige Comprar o Alquilar para filtrar por precio.')
    expect(priceHint(rent(null))).toBe('Elige un plazo para filtrar por precio.')
    expect(priceHint({ ...base, operationType: 'venta' })).toBeNull()
    expect(priceHint(rent('longTerm'))).toBeNull()
    expect(priceHint(rent('shortTerm'))).toBeNull()
  })
  it('Plazo «Todos» filters nothing by price, whatever was left behind', () => {
    expect(priceThatApplies(rent(null, { priceMin: 80, priceMax: 300 }))).toMatchObject({ priceMin: null, priceMax: null })
  })
  it('Corto plazo keeps its nightly price, in soles', () => {
    const night = rent('shortTerm', { priceMin: 80, priceMax: 300 })
    expect(priceThatApplies(night)).toBe(night)
    expect(priceThatApplies({ ...night, priceCurrency: 'USD' })).toMatchObject({ priceCurrency: 'PEN', priceMax: 300 })
  })
  it('another Plazo clears a price that no longer applies; the same Plazo keeps it', () => {
    const month = rent('longTerm', { priceMin: 800, priceMax: 2500 })
    expect(withDuration(month, 'shortTerm')).toMatchObject({ rentalDurationType: 'shortTerm', priceMin: null, priceMax: null, priceCurrency: 'PEN' })
    expect(withDuration(month, null)).toMatchObject({ rentalDurationType: null, priceMin: null, priceMax: null })
    expect(withDuration(month, 'longTerm')).toBe(month)
  })
  it('another kind clears the Plazo too (Comprar has none)', () => {
    expect(withOperation(rent('shortTerm', { priceMax: 300 }), 'venta')).toMatchObject({ operationType: 'venta', rentalDurationType: null, priceMax: null })
  })
})
