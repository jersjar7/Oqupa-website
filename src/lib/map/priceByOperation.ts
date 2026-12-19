// FIX-O-w (ADR-100; concept batch O: A2 w-x-filters, A3 w-x-filters-rent, L9
// m-w-filters, L10 m-w-filters-rent). Sales are priced in dollars and rents in
// soles a month, so one range cannot cover both kinds. With «Todas» there is
// no price, only a hint; Comprar types dollars; Alquilar types «Precio al mes»
// in soles. Choosing another kind clears a price that no longer applies.
//
// FIX-P-w (concept batch P: A3 w-x-filters-rent, A4 w-x-filters-rent-any, A5
// w-x-filters-rent-short, L10–L12). Short stays are published with a price per
// night, so under Alquilar the price follows the Plazo too: with «Todos» there
// is no price, only a hint; Largo plazo types «Precio al mes», Corto plazo
// «Precio por noche», both in soles. Another Plazo clears a price that no
// longer applies.
//
// Used only with `webMapAllDefault` on; off, the old dollars/soles switch stays.
import type { MapFilters } from '@/types/explore'

/** Batch O's final words, here and nowhere else. */
export const PRICE_WORDS = {
  price: 'Precio',
  perMonth: 'Precio al mes',
  hint: 'Elige Comprar o Alquilar para filtrar por precio.',
  /** Batch P's final words. */
  perNight: 'Precio por noche',
  pickPlazo: 'Elige un plazo para filtrar por precio.',
} as const

type Operation = MapFilters['operationType']
type Plazo = MapFilters['rentalDurationType']

/** The currency each kind is priced in: dollars to buy, soles to rent. */
export function currencyFor(op: Operation): MapFilters['priceCurrency'] {
  return op === 'alquiler' ? 'PEN' : 'USD'
}

/** Another kind chosen: its currency, no Plazo, and no price left over from the last one. */
export function withOperation<F extends MapFilters>(f: F, op: Operation): F {
  if (f.operationType === op) return f
  return { ...f, operationType: op, rentalDurationType: null, priceMin: null, priceMax: null, priceCurrency: currencyFor(op) }
}

/** Another Plazo chosen: a month and a night are different prices, so the last one goes. */
export function withDuration<F extends MapFilters>(f: F, r: Plazo): F {
  if (f.rentalDurationType === r) return f
  return { ...f, rentalDurationType: r, priceMin: null, priceMax: null, priceCurrency: currencyFor(f.operationType) }
}

/** No price can be typed: «Todas», or Alquilar with Plazo «Todos». */
function noPrice(f: Pick<MapFilters, 'operationType' | 'rentalDurationType'>): boolean {
  return f.operationType === null || (f.operationType === 'alquiler' && f.rentalDurationType === null)
}

/** The Precio heading: «Precio al mes» or «Precio por noche» once a Plazo is chosen. */
export function priceHeading(f: Pick<MapFilters, 'operationType' | 'rentalDurationType'>): string {
  if (f.operationType !== 'alquiler') return PRICE_WORDS.price
  if (f.rentalDurationType === 'longTerm') return PRICE_WORDS.perMonth
  if (f.rentalDurationType === 'shortTerm') return PRICE_WORDS.perNight
  return PRICE_WORDS.price
}

/** The line shown instead of the price boxes, or null when they show. */
export function priceHint(f: Pick<MapFilters, 'operationType' | 'rentalDurationType'>): string | null {
  if (f.operationType === null) return PRICE_WORDS.hint
  if (noPrice(f)) return PRICE_WORDS.pickPlazo
  return null
}

/** The price the filters really use: none with «Todas» or Plazo «Todos», always in the kind's currency. */
export function priceThatApplies(f: MapFilters): MapFilters {
  if (noPrice(f)) {
    return f.priceMin == null && f.priceMax == null ? f : { ...f, priceMin: null, priceMax: null }
  }
  const currency = currencyFor(f.operationType)
  return f.priceCurrency === currency ? f : { ...f, priceCurrency: currency }
}
