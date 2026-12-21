// WEB-CARD (ADR-102, K20): the words of the one listing card.
import { describe, expect, it } from 'vitest'
import { mapListing } from './mapListingFixture'
import { cardOperationLabel, cardPrice, cardSpecs, cardTags, cardTitle, cardZone } from '../listingCardWords'

const NOW = new Date('2026-12-20T00:00:00Z').getTime()

describe('cardTitle', () => {
  it('is «Tipo en zona», the urbanización first', () => {
    expect(cardTitle(mapListing({ urbanizacion: 'Los Ejidos', distrito: 'Piura' }))).toBe('Casa en Los Ejidos')
  })
  it('falls back to the district', () => {
    expect(cardTitle(mapListing({ type: 'departamento', distrito: 'Castilla' }))).toBe('Departamento en Castilla')
  })
  it('zone drops a leading «Urb.»', () => {
    expect(cardZone(mapListing({ urbanizacion: 'Urb. Miraflores' }))).toBe('Miraflores')
  })
})

describe('cardSpecs', () => {
  it('bedrooms, bathrooms and metres in one line', () => {
    expect(cardSpecs(mapListing({ bedrooms: 4, bathrooms: 3, area: 240 }))).toBe('4 hab. · 3 baños · 240 m²')
  })
  it('one bathroom is singular, zero bedrooms stay 0', () => {
    expect(cardSpecs(mapListing({ bedrooms: 0, bathrooms: 1, area: 50 }))).toBe('0 hab. · 1 baño · 50 m²')
  })
  it('a lot says its metres of land', () => {
    expect(cardSpecs(mapListing({ type: 'terreno', area: 300 }))).toBe('300 m² de terreno')
  })
})

describe('cardOperationLabel and cardPrice', () => {
  it('Venta', () => {
    expect(cardOperationLabel(mapListing())).toBe('Venta')
    expect(cardPrice(mapListing({ amount: 182000, currency: 'USD' }))).toEqual({ amount: 'US$ 182,000', suffix: '' })
  })
  it('Alquiler with its period', () => {
    const i = mapListing({ operation: 'alquiler', amount: 1800, currency: 'PEN' })
    expect(cardOperationLabel(i)).toBe('Alquiler')
    expect(cardPrice(i)).toEqual({ amount: 'S/. 1,800', suffix: '/mes' })
  })
  it('a shared house says «Venta · Desde» and its cheapest offer', () => {
    const i = { ...mapListing({ amount: 300000 }), house: { id: 'h', count: 3, minPrice: { amount: 182000, currency: 'USD' as const }, newestAt: null } }
    expect(cardOperationLabel(i)).toBe('Venta · Desde')
    expect(cardPrice(i).amount).toBe('US$ 182,000')
  })
})

describe('cardTags', () => {
  const house = (count: number) => ({ id: 'h', count, minPrice: null, newestAt: null })
  it('Destacado wins over Nuevo and Ya la viste', () => {
    const i = mapListing({ boosted: true, publishedAt: new Date(NOW - 3600_000) })
    expect(cardTags(i, { viewed: true, now: NOW }).map((t) => t.kind)).toEqual(['destacado'])
  })
  it('Nuevo, then Ya la viste', () => {
    const fresh = mapListing({ publishedAt: new Date(NOW - 3600_000) })
    expect(cardTags(fresh, { viewed: false, now: NOW }).map((t) => t.kind)).toEqual(['nuevo'])
    const old = mapListing({ publishedAt: new Date(NOW - 30 * 86400_000) })
    expect(cardTags(old, { viewed: true, now: NOW }).map((t) => t.kind)).toEqual(['viste'])
    expect(cardTags(old, { viewed: false, now: NOW })).toEqual([])
  })
  it('Lo ofrecen N is the only second tag, for a shared house', () => {
    const i = { ...mapListing({ publishedAt: new Date(NOW - 3600_000) }), house: house(3) }
    const tags = cardTags(i, { viewed: false, now: NOW })
    expect(tags.map((t) => t.kind)).toEqual(['nuevo', 'ofrecen'])
    expect(tags[1]!.label).toBe('Lo ofrecen 3')
  })
  it('a house with one offer has no Lo ofrecen', () => {
    const i = { ...mapListing(), house: house(1) }
    expect(cardTags(i, { viewed: false, now: NOW })).toEqual([])
  })
  it('never more than two', () => {
    const i = { ...mapListing({ boosted: true }), house: house(2) }
    expect(cardTags(i, { viewed: true, now: NOW })).toHaveLength(2)
  })
})
