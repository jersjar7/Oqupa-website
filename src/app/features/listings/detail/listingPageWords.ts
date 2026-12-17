// DISC-04 — the words and choices of the redesigned listing page (concept
// board w-listing, w-x-share, w-x-share-phone, w-x-gallery, w-sold), kept out
// of the components so each rule has one test.
import type { Listing } from '@/types/listing'
import { CURRENCY_SYMBOLS, type ListingStatus, type RentalDurationType } from '@/types/enums'
import { getPriceSuffix } from '@/lib/formatters'
import type { ListingWithProperty } from '@/types/explore'
import { mapPointOf } from '@/lib/map/mapPoint'

export interface Offerer {
  kind: 'owner' | 'asesor'
  /** "Dueño directo" for a private owner — only businesses are public (concept rule 4). */
  name: string
  photoKey: string | null
  /**
   * PUB-15/16: an accepted asesor answers buyers. ALN-05: named when his
   * profile is public (asesorProfiles), else «Lo atiende un asesor».
   */
  handledBy: string | null
  /** LST-04: "Registro MVCS N.º {mvcs}" — only when the server wrote the number. */
  mvcs?: string
}

/**
 * The one offerer the side panel shows until shared houses exist ("Lo ofrecen
 * N" comes with them). The contact itself is routed by the server
 * (getListingContact), which reaches the accepted asesor; this only says so.
 */
export function offererOf(
  listing: Pick<Listing, 'role' | 'ownerDisplayName' | 'ownerPhotoKey' | 'assignedRealtorId' | 'assignmentStatus' | 'asesorMvcs'>,
  { asesorName = null }: { asesorName?: string | null } = {},
): Offerer {
  const tidy = asesorName?.replace(/\s+/g, ' ').trim()
  const named = tidy && tidy.length > 60 ? `${tidy.slice(0, 59)}…` : tidy
  const handledBy = listing.assignmentStatus === 'accepted' && listing.assignedRealtorId
    ? (named ? `Lo atiende ${named}, asesor` : 'Lo atiende un asesor')
    : null
  const mvcsText = listing.asesorMvcs?.trim()
  const mvcs = mvcsText ? { mvcs: mvcsText } : {}
  if (listing.role === 'realtor') {
    const name = listing.ownerDisplayName?.trim()
    return { kind: 'asesor', name: name || 'Asesor', photoKey: listing.ownerPhotoKey || null, handledBy, ...mvcs }
  }
  return { kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy, ...mvcs }
}

/**
 * ALN-05: the asesor whose name «Lo atiende …» may show — the one the server
 * routes buyers to (functions `representativeOf`): `representation.uid` when the
 * listing has one, else the accepted assignment mirror. null = nobody to name.
 */
export function answeringAsesorUid(
  listing: Pick<Listing, 'representationUid' | 'assignedRealtorId' | 'assignmentStatus'>,
): string | null {
  if (listing.representationUid !== undefined) return listing.representationUid || null
  return listing.assignmentStatus === 'accepted' && listing.assignedRealtorId ? listing.assignedRealtorId : null
}

/** ALN-05 (w-listing-agent): the line above the contact when an asesor attends. */
export const HANDLED_BY_NOTE = 'Tu mensaje le llega al asesor que eligió el dueño.'

/**
 * ACC-13 (03 §2.2 "sin asesor", ADR-086 #10): a company listing nobody
 * attends yet stays on the map but takes no contact. "Sol del Norte está
 * eligiendo quién te atiende"; null for every other listing.
 */
export function choosingLine(listing: Pick<Listing, 'inmId' | 'representationUid' | 'ownerDisplayName'>): string | null {
  if (!listing.inmId || listing.representationUid !== null) return null
  const name = listing.ownerDisplayName?.trim()
  return `${name || 'La inmobiliaria'} está eligiendo quién te atiende`
}

const DAY = 86_400_000

/** "Publicado hace 2 días" — counted in whole days; null when the date is unknown. */
export function publishedAgo(date: Date | undefined, now: Date = new Date()): string | null {
  if (!date || Number.isNaN(date.getTime())) return null
  const days = Math.floor((now.getTime() - date.getTime()) / DAY)
  if (days <= 0) return 'Publicado hoy'
  if (days === 1) return 'Publicado ayer'
  if (days < 30) return `Publicado hace ${days} días`
  const months = Math.floor(days / 30)
  if (months < 12) return `Publicado hace ${months} ${months === 1 ? 'mes' : 'meses'}`
  return 'Publicado hace más de un año'
}

/** The noun with its demonstrative, as the page says it. */
const THIS_ONE: Record<string, string> = {
  casa: 'Esta casa',
  departamento: 'Este departamento',
  terreno: 'Este terreno',
  oficina: 'Esta oficina',
  local: 'Este local',
  hospedaje: 'Este alojamiento',
  habitacion: 'Este cuarto',
}

/** "Esta casa ya se vendió" / "Este departamento ya se alquiló"; null while it is open. */
export function closedHeadline(status: ListingStatus, propertyType: string): string | null {
  const verb = status === 'sold' ? 'vendió' : status === 'rented' ? 'alquiló' : null
  if (!verb) return null
  return `${THIS_ONE[propertyType] ?? 'Esta propiedad'} ya se ${verb}`
}

/** The link as a person reads it in the Compartir box: no "https://". */
export function linkForReading(link: string): string {
  return link.replace(/^https?:\/\//, '')
}

function distanceSq(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = a.lat - b.lat
  const dLng = (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)
  return dLat * dLat + dLng * dLng
}

/**
 * Parecidas cerca: active listings of the same operation, the same kind of home
 * first, then nearest — measured between PUBLIC points (a hidden address is
 * placed where the map places it), never itself, at most `limit`.
 */
export function similarHomes(
  target: ListingWithProperty,
  candidates: ListingWithProperty[],
  limit = 4,
): ListingWithProperty[] {
  const here = mapPointOf(target)
  return candidates
    .filter((c) => c.listing.id !== target.listing.id && c.listing.operationType === target.listing.operationType)
    .map((c) => ({
      c,
      sameKind: c.property.propertyType === target.property.propertyType ? 0 : 1,
      d: distanceSq(here, mapPointOf(c)),
    }))
    .sort((a, b) => a.sameKind - b.sameKind || a.d - b.d)
    .slice(0, limit)
    .map((x) => x.c)
}

/** "Parecidas en Miraflores y Castilla"; three or more districts read "Parecidas cerca". */
export function similarHeading(items: ListingWithProperty[]): string {
  const districts = [...new Set(items.map((i) => i.property.location?.distrito).filter(Boolean))]
  if (districts.length === 1) return `Parecidas en ${districts[0]}`
  if (districts.length === 2) return `Parecidas en ${districts[0]} y ${districts[1]}`
  return 'Parecidas cerca'
}

/**
 * The link a buyer shares: today's /property/{id} shape (LST-13), tagged as an
 * Oqupa share made on the web, with the destination when we know it (AN-03).
 */
export function listingShareLink(origin: string, listingId: string, destination?: 'whatsapp' | 'copy' | 'email'): string {
  const q = new URLSearchParams({ utm_source: 'share', utm_medium: 'web' })
  if (destination) q.set('utm_content', destination)
  return `${origin}/property/${encodeURIComponent(listingId)}?${q.toString()}`
}

/** A phone browser opens the phone's own share sheet; a computer, Oqupa's Compartir window. */
export function shareMode(nav: { share?: unknown }, coarsePointer: boolean): 'sheet' | 'window' {
  return coarsePointer && typeof nav.share === 'function' ? 'sheet' : 'window'
}

export function mailtoFor(title: string, link: string): string {
  return `mailto:?subject=${encodeURIComponent(`${title} · Oqupa`)}&body=${encodeURIComponent(link)}`
}

/** "US$ 1,200" / "S/. 150,000" — in the listing's own currency. */
export function priceInItsCurrency(price: { amount?: number; currency?: string } | undefined): string {
  if (!price?.amount) return 'Precio no disponible'
  const symbol = CURRENCY_SYMBOLS[price.currency as keyof typeof CURRENCY_SYMBOLS] ?? 'S/.'
  return `${symbol} ${price.amount.toLocaleString('es-PE')}`
}

/** "US$ 182,000" or "S/. 1,800 /mes": the price as a buyer reads it, with a rental's period. */
export function priceWithPeriod(
  price: { amount?: number; currency?: string } | undefined,
  operationType: string,
  rentalDurationType?: RentalDurationType,
): string {
  const suffix = getPriceSuffix(operationType, rentalDurationType)
  const base = priceInItsCurrency(price)
  return suffix && price?.amount ? `${base} ${suffix}` : base
}

/** Where a card says a listing is: never the street; only the district when it hides its address. */
export function publicPlace(showExactLocation: boolean | undefined, location: { urbanizacion?: string; distrito?: string } | undefined): string {
  if (showExactLocation === false) return location?.distrito ?? ''
  return [location?.urbanizacion, location?.distrito].filter(Boolean).join(', ')
}

/** "Sobre esta casa" — the description's heading, named after the kind of home. */
export function aboutHeading(propertyType: string): string {
  const one = THIS_ONE[propertyType] ?? 'Esta propiedad'
  return `Sobre ${one.charAt(0).toLowerCase()}${one.slice(1)}`
}

/** "2 cocheras"; nothing when there are none. */
export function parkingLabel(count: number | null | undefined): string | null {
  if (count == null || !(count > 0)) return null
  return `${count} ${count === 1 ? 'cochera' : 'cocheras'}`
}
