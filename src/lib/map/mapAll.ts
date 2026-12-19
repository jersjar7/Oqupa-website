// MAP-ALL-w (ADR-100; concept batch N: A1 w-home, A2 w-x-filters, L1
// m-w-home, L9 m-w-filters) — Explorar opens on every listing, sale and rent
// together. Neither «Comprar» nor «Alquilar» is on at first; tapping the chosen
// one again shows everything; the Filtros window's «Operación» offers Todas,
// Comprar and Alquilar. With the switch on, the page loads both kinds in one
// query (status + boostScore + publishedAt) and picks the kind here, so a chip
// never refetches and the window's count follows its own draft.
//
// Behind `webMapAllDefault` (on for staging only): it changes what live
// visitors see first. Off, Explorar opens on Comprar exactly as before.
import { ALQUILER_ALL_PROPERTY_TYPES, ALQUILER_LONG_TERM_PROPERTY_TYPES, ALQUILER_SHORT_TERM_PROPERTY_TYPES, VENTA_PROPERTY_TYPES, type PropertyType } from '@/types/enums'
import { listingsInsideBounds } from './listLogic'
import type { Bounds } from './mapPoint'
import type { ListingWithProperty, MapFilters } from '@/types/explore'

export const MAP_ALL_SWITCH = 'webMapAllDefault'

export type Operation = MapFilters['operationType']

/** Both kinds in one query: twice the classic ceiling (10 pages of 30), so each kind keeps its room. */
export const BOTH_KINDS_MAX_PAGES = 20

/**
 * The new words (batch N, approved by Jerson 2026-12-19), here and nowhere else.
 * «N propiedades en esta zona» replaces «… en esta zona del mapa».
 */
export const MAP_ALL_WORDS = {
  zone: 'en esta zona',
  operation: 'Operación',
  all: 'Todas',
  buy: 'Comprar',
  rent: 'Alquilar',
  /** The list when the filters leave nothing in view and both kinds show. */
  emptyAll: 'Aquí no hay propiedades',
} as const

/** How Explorar opens: everything when on, unless it was sent to one kind (after publishing, PUB-08). */
export function startingOperation(allDefault: boolean, arrival: 'venta' | 'alquiler' | undefined): Operation {
  if (arrival) return arrival
  return allDefault ? null : 'venta'
}

/** A chip tapped: the chosen one again shows everything (on); off, a chip just stays on. */
export function nextOperation(current: Operation, tapped: 'venta' | 'alquiler', allDefault: boolean): Operation {
  return allDefault && current === tapped ? null : tapped
}

/** The listings of one kind, or all of them. The listing's own field is the one the server queries. */
export function keepOperation(items: ListingWithProperty[], op: Operation): ListingWithProperty[] {
  if (!op) return items
  return items.filter((i) => i.listing.operationType === op)
}

/** The other kind in view, for the empty list's offer; none while both show. */
export function otherOperationCount(items: ListingWithProperty[], op: Operation, bounds: Bounds | null): number {
  if (!op || !bounds) return 0
  return listingsInsideBounds(keepOperation(items, op === 'venta' ? 'alquiler' : 'venta'), bounds).length
}

/** Tipo's choices: every type while both kinds show. */
export function typesForOperation(f: Pick<MapFilters, 'operationType' | 'rentalDurationType'>): PropertyType[] {
  if (f.operationType === 'venta') return VENTA_PROPERTY_TYPES
  if (f.operationType === null) return ALQUILER_ALL_PROPERTY_TYPES
  if (f.rentalDurationType === 'shortTerm') return ALQUILER_SHORT_TERM_PROPERTY_TYPES
  if (f.rentalDurationType === 'longTerm') return ALQUILER_LONG_TERM_PROPERTY_TYPES
  return ALQUILER_ALL_PROPERTY_TYPES
}
