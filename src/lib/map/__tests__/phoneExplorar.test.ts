import { describe, it, expect } from 'vitest'
import { PHONE_EXPLORAR_SWITCH, PHONE_EXPLORAR_WORDS, emptyFiltersSummary, expandBounds, phoneSortLabel } from '../phoneExplorar'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = {
  operationType: 'venta', rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null,
  priceCurrency: 'USD', bedroomsMin: null, publishedBy: null,
}

describe('phone Explorar words and helpers (m-w-empty, m-w-list-ios)', () => {
  it('has its own switch', () => expect(PHONE_EXPLORAR_SWITCH).toBe('phoneExplorar'))
  it('uses the drawn words', () => {
    expect(PHONE_EXPLORAR_WORDS.loadingMap).toBe('Cargando el mapa…')
    expect(PHONE_EXPLORAR_WORDS.emptyTitle).toBe('No hay propiedades con estos filtros aquí')
    expect(PHONE_EXPLORAR_WORDS.clearFilters).toBe('Quitar filtros')
    expect(PHONE_EXPLORAR_WORDS.widenArea).toBe('Ampliar la zona')
  })
  it('summarises the filters like the drawing', () => {
    const f = { ...base, propertyTypes: ['casa'] as MapFilters['propertyTypes'], bedroomsMin: 4, priceMax: 120000 }
    expect(emptyFiltersSummary(f)).toBe('Casa · 4+ hab. · hasta US$ 120,000')
  })
  it('summary skips what is not chosen', () => {
    expect(emptyFiltersSummary({ ...base, publishedBy: 'asesores' })).toBe('Asesores')
    expect(emptyFiltersSummary(base)).toBe('')
  })
  it('widens the view around its centre', () => {
    const b = expandBounds({ south: 0, west: 0, north: 2, east: 4 }, 2)
    expect(b).toEqual({ south: -1, west: -2, north: 3, east: 6 })
  })
  it('the phone list calls the first sort «Recientes»', () => {
    expect(phoneSortLabel('recomendados')).toBe('Recientes')
    expect(phoneSortLabel('masGrandes')).toBe('Más grandes')
  })
})
