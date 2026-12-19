// MAP-ALL-w (ADR-100): the map opens on every listing, sale and rent; tapping
// the chosen chip again shows everything. Behind `webMapAllDefault`.
import { describe, it, expect } from 'vitest'
import {
  MAP_ALL_SWITCH, MAP_ALL_WORDS, keepOperation, nextOperation, otherOperationCount, startingOperation, typesForOperation,
} from '../mapAll'
import { mapListing } from './mapListingFixture'
import { ALQUILER_ALL_PROPERTY_TYPES, ALQUILER_LONG_TERM_PROPERTY_TYPES, VENTA_PROPERTY_TYPES } from '@/types/enums'

const sale = mapListing({ id: 's', operation: 'venta' })
const rent = mapListing({ id: 'r', operation: 'alquiler' })
const far = mapListing({ id: 'far', operation: 'alquiler', lat: -12, lng: -77 })

describe('mapAll', () => {
  it('the switch name, off by default everywhere but staging', () => {
    expect(MAP_ALL_SWITCH).toBe('webMapAllDefault')
  })
  it('the new words live here, once', () => {
    expect(MAP_ALL_WORDS).toEqual({ zone: 'en esta zona', operation: 'Operación', all: 'Todas', buy: 'Comprar', rent: 'Alquilar', emptyAll: 'Aquí no hay propiedades' })
  })
  it('opens on everything when on; on sale (or the arrival) when off', () => {
    expect(startingOperation(true, undefined)).toBeNull()
    expect(startingOperation(true, 'alquiler')).toBe('alquiler')
    expect(startingOperation(false, undefined)).toBe('venta')
    expect(startingOperation(false, 'alquiler')).toBe('alquiler')
  })
  it('tapping the chosen chip again shows everything (only when on)', () => {
    expect(nextOperation(null, 'venta', true)).toBe('venta')
    expect(nextOperation('venta', 'alquiler', true)).toBe('alquiler')
    expect(nextOperation('venta', 'venta', true)).toBeNull()
    expect(nextOperation('alquiler', 'alquiler', true)).toBeNull()
    expect(nextOperation('venta', 'venta', false)).toBe('venta')
  })
  it('keeps one kind, or both', () => {
    expect(keepOperation([sale, rent], null).map((i) => i.listing.id)).toEqual(['s', 'r'])
    expect(keepOperation([sale, rent], 'venta').map((i) => i.listing.id)).toEqual(['s'])
    expect(keepOperation([sale, rent], 'alquiler').map((i) => i.listing.id)).toEqual(['r'])
  })
  it('the other kind in view, for the empty list; none while both show', () => {
    const b = { south: -6, north: -4, west: -81, east: -80 }
    expect(otherOperationCount([sale, rent, far], 'venta', b)).toBe(1)
    expect(otherOperationCount([sale, rent, far], 'alquiler', b)).toBe(1)
    expect(otherOperationCount([sale, rent, far], null, b)).toBe(0)
    expect(otherOperationCount([sale, rent, far], 'venta', null)).toBe(0)
  })
  it('Tipo offers every type while both show', () => {
    expect(typesForOperation({ operationType: null, rentalDurationType: null })).toEqual(ALQUILER_ALL_PROPERTY_TYPES)
    expect(typesForOperation({ operationType: 'venta', rentalDurationType: null })).toEqual(VENTA_PROPERTY_TYPES)
    expect(typesForOperation({ operationType: 'alquiler', rentalDurationType: 'longTerm' })).toEqual(ALQUILER_LONG_TERM_PROPERTY_TYPES)
  })
})

// PUB-38b (ADR-100) replaces MAP-ALL-w's first answer (record nothing until a
// kind is chosen): while both kinds show, the search is sent once as side
// 'ambos'. The server counts it once for each district — never as one sale and
// one rent search — and «Qué buscan en tu zona» counts it once on either kind's
// listing.
import { searchFrom } from '@/hooks/useMapSearchReport'
describe('the search report while both kinds show', () => {
  const f = { operationType: null, priceMin: null, priceMax: null, priceCurrency: 'USD' as const }
  const b = { south: -5.22, north: -5.16, west: -80.66, east: -80.6 }
  it('is one search of both kinds, with the same filters as any other', () => {
    const s = searchFrom(f, b, 3.7)
    expect(s?.side).toBe('ambos')
    expect(s?.points).toHaveLength(16)
    expect(s?.filters).toEqual({ types: [], rental: null, bedroomsMin: null, publishedBy: null })
    expect(searchFrom({ ...f, operationType: 'venta' }, b, 3.7)?.side).toBe('venta')
  })
  it('a price set with both kinds showing still goes in soles', () => {
    expect(searchFrom({ ...f, priceMax: 1000 }, b, 3.7)).toMatchObject({ side: 'ambos', priceMin: null, priceMax: 3700 })
  })
  it('an unknown kind is still not a search', () => {
    expect(searchFrom({ ...f, operationType: 'otro' }, b, 3.7)).toBeNull()
  })
})
