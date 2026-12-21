// WEB-CARD (ADR-102, concept K20): the words of the one listing card — «Casa en
// Los Ejidos», «4 hab. · 3 baños · 240 m²», «Venta · Desde», the price and the
// tags on the photo. Pure, so every place that draws the card says the same.
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import { formatMoney, getPriceSuffix } from '@/lib/formatters'
import { isBoostLive } from '@/lib/boostState'
import { findDistrict } from './peruGeography'
import { listingIsNuevo } from './nuevo'
import type { ListingWithProperty } from '@/types/explore'

/** «Los Ejidos»: the urbanización (without a leading «Urb.»), else the district. */
export function cardZone({ property }: ListingWithProperty): string {
  const loc = property.location
  const urb = (loc?.urbanizacion ?? '').trim().replace(/^urb\.?\s+/i, '')
  if (urb) return urb
  const district = (loc?.distrito ?? '').trim()
  return findDistrict(loc?.distrito, loc?.provincia)?.distrito ?? district
}

const typeWord = (item: ListingWithProperty): string =>
  PROPERTY_TYPE_LABELS[item.property.propertyType as keyof typeof PROPERTY_TYPE_LABELS] ?? item.property.propertyType

/** «Casa en Los Ejidos». */
export function cardTitle(item: ListingWithProperty): string {
  const zone = cardZone(item)
  return zone ? `${typeWord(item)} en ${zone}` : typeWord(item)
}

const m2 = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })} m²`

/** «4 hab. · 3 baños · 240 m²»; a lot says «300 m² de terreno». */
export function cardSpecs({ property }: ListingWithProperty): string {
  const area = property.specs?.totalAreaInSquareMeters ?? 0
  if (property.propertyType === 'terreno') return area > 0 ? `${m2(area)} de terreno` : ''
  const beds = property.specs?.bedroomCount
  const baths = property.specs?.bathroomCount
  return [
    typeof beds === 'number' ? `${beds} hab.` : null,
    typeof baths === 'number' && baths > 0 ? (baths === 1 ? '1 baño' : `${baths} baños`) : null,
    area > 0 ? m2(area) : null,
  ].filter(Boolean).join(' · ')
}

/** «Venta», «Alquiler», or «Venta · Desde» for a shared house (the label is drawn uppercase by the card). */
export function cardOperationLabel({ listing, house }: ListingWithProperty): string {
  const word = listing.operationType === 'alquiler' ? 'Alquiler' : 'Venta'
  return house?.minPrice ? `${word} · Desde` : word
}

/** The price in its own currency and, for a rent, its period apart («/mes»). */
export function cardPrice({ listing, property, house }: ListingWithProperty): { amount: string; suffix: string } {
  const price = house?.minPrice ?? listing.price
  if (!price?.amount) return { amount: 'Precio no disponible', suffix: '' }
  return {
    amount: formatMoney(price.amount, price.currency),
    suffix: getPriceSuffix(listing.operationType, property.rentalDurationType).trim(),
  }
}

export type CardTagKind = 'destacado' | 'nuevo' | 'viste' | 'ofrecen'
export interface CardTag { kind: CardTagKind; label: string }

/**
 * The tags on the photo's corner: at most two. DESTACADO, else NUEVO, else YA LA
 * VISTE; then, only second, LO OFRECEN N. Never a line of their own in the body.
 */
export function cardTags(
  item: ListingWithProperty,
  { viewed = false, now = Date.now(), destacado, nuevo }: { viewed?: boolean; now?: number; destacado?: boolean; nuevo?: boolean } = {},
): CardTag[] {
  const tags: CardTag[] = []
  if (destacado ?? isBoostLive(item.listing, now)) tags.push({ kind: 'destacado', label: 'Destacado' })
  else if (nuevo ?? listingIsNuevo(item, now)) tags.push({ kind: 'nuevo', label: 'Nuevo' })
  else if (viewed) tags.push({ kind: 'viste', label: 'Ya la viste' })
  if (item.house && item.house.count > 1) tags.push({ kind: 'ofrecen', label: `Lo ofrecen ${item.house.count}` })
  return tags.slice(0, 2)
}
