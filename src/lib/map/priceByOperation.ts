// FIX-O-w (ADR-100; concept batch O: A2 w-x-filters, A3 w-x-filters-rent, L9
// m-w-filters, L10 m-w-filters-rent). Sales are priced in dollars and rents in
// soles a month, so one range cannot cover both kinds. With «Todas» there is
// no price, only a hint; Comprar types dollars; Alquilar types «Precio al mes»
// in soles. Choosing another kind clears a price that no longer applies.
//
// Used only with `webMapAllDefault` on; off, the old dollars/soles switch stays.
import type { MapFilters } from '@/types/explore'

/** Batch O's final words, here and nowhere else. */
export const PRICE_WORDS = {
  price: 'Precio',
  perMonth: 'Precio al mes',
  hint: 'Elige Comprar o Alquilar para filtrar por precio.',
} as const

type Operation = MapFilters['operationType']

/** The currency each kind is priced in: dollars to buy, soles to rent. */
export function currencyFor(op: Operation): MapFilters['priceCurrency'] {
  return op === 'alquiler' ? 'PEN' : 'USD'
}

/** Another kind chosen: its currency, and no price left over from the last one. */
export function withOperation<F extends MapFilters>(f: F, op: Operation): F {
  if (f.operationType === op) return f
  return { ...f, operationType: op, priceMin: null, priceMax: null, priceCurrency: currencyFor(op) }
}

/** The price the filters really use: none with «Todas», always in the kind's currency. */
export function priceThatApplies(f: MapFilters): MapFilters {
  if (f.operationType === null) {
    return f.priceMin == null && f.priceMax == null ? f : { ...f, priceMin: null, priceMax: null }
  }
  const currency = currencyFor(f.operationType)
  return f.priceCurrency === currency ? f : { ...f, priceCurrency: currency }
}
