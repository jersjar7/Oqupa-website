// LST-12 (ADR-071, platform spec 02 §3.3) — the one function that turns a
// listing's stored status and availability into the word people see.
//
// The stored status of a Reservada stays 'active' (installed apps, both TV
// apps and the sitemap query status == 'active'); `availability: 'reserved'`
// beside it is what makes it Reservada. "Activo" is never shown again
// (PUB-01): an active listing reads "Disponible".
import type { Listing } from '@/types/listing'
import { LISTING_STATUS_LABELS } from '@/types/enums'
import { LISTING_STATUS_TONE } from '@/lib/listingStatusTone'
import type { PhotoOverlayTone } from '@/app/components/ui/PhotoOverlayBadge'

type StatusFields = Pick<Listing, 'status' | 'availability'>

/** Property types named with a masculine noun (el departamento, el terreno…). */
const MASCULINE = new Set(['departamento', 'terreno', 'local', 'hospedaje', 'habitacion'])

const agrees = (propertyType: string | undefined, f: string, m: string) =>
  (propertyType && MASCULINE.has(propertyType) ? m : f)

/** Reservada only while active: a stale field on a closed listing never shows. */
export function isReserved(listing: StatusFields): boolean {
  return listing.status === 'active' && listing.availability === 'reserved'
}

export function listingStatusWord(listing: StatusFields, propertyType?: string): string {
  if (isReserved(listing)) return agrees(propertyType, 'Reservada', 'Reservado')
  return LISTING_STATUS_LABELS[listing.status] ?? LISTING_STATUS_LABELS.deactivated
}

/** The badge dot: green Disponible, yellow Reservada, grey the rest. */
export function listingStatusTone(listing: StatusFields): PhotoOverlayTone {
  if (isReserved(listing)) return 'warning'
  return LISTING_STATUS_TONE[listing.status] ?? 'neutral'
}

/** What a buyer reads on a Reservada (02 §3.3: it asks for no new contacts). */
export function reservedLine(propertyType?: string): string {
  return `${agrees(propertyType, 'Está reservada', 'Está reservado')}: por ahora no recibe contactos nuevos.`
}

/**
 * ALN-05 (w-listing-reserved): the card in «Lo ofrece» on a Reservada — what
 * it means, said before the contact button, which is off.
 */
export function reservedCard(propertyType?: string): { title: string; line: string } {
  return { title: agrees(propertyType, 'Está reservada', 'Está reservado'), line: 'Por ahora no recibe contactos nuevos.' }
}
