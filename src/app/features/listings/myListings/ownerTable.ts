// PUB-14 — Mis propiedades as a table (concept w-misprops, w-x-ownermenu,
// w-status). Pure rules only: what the status chip says, which statuses it
// offers, and the gateway commands one change takes. No Firebase, no React.
//
// The stored status never says "Reservada": a Reservada is an active listing
// with `availability: 'reserved'` beside it (LST-12, ADR-071). So one chip
// change can be one or two commands:
//
//   Disponible ↔ Reservada               listing.setAvailability
//   active → Pausada / Vendida / Alquilada listing.setStatus (the server
//                                          clears the reservation itself)
//   Pausada / Vendida / Alquilada → Disponible   listing.setStatus active
//   Pausada / Vendida / Alquilada → Reservada    setStatus active, then
//                                                setAvailability reserved
//
// What the server never allows from here (listing-status.js FROM): a closed
// listing straight to Pausada, or a paused one straight to Vendida. The chip
// does not offer them.
import type { Listing } from '@/types/listing'
import type { Gender, ListingStatus as ChipStatus } from '@/app/components/ui/StatusChip'
import { isReserved } from '@/lib/listingStatusWord'

export type { ChipStatus }

/** The server switch for this page (config/capabilities); off on production. */
export const MIS_PROPIEDADES_TABLE_SWITCH = 'misPropiedadesTable'

/** The statuses the nightly numbers are built for (functions/lib/owner-analytics.js OWNER_STATUSES). */
export const NUMBERS_STATUSES: ReadonlySet<string> = new Set(['active', 'deactivated', 'expired', 'sold', 'rented'])

/** Property types named with a masculine noun (el departamento, el terreno…); the same list as listingStatusWord. */
const MASCULINE = new Set(['departamento', 'terreno', 'local', 'hospedaje', 'habitacion'])

export function genderOf(propertyType: string | null | undefined): Gender {
  return propertyType && MASCULINE.has(propertyType) ? 'm' : 'f'
}

type StatusFields = Pick<Listing, 'status' | 'availability'>

/** The chip's word for a listing. An old 'expired' reads Pausada, as Desactivado did (ADR-014). */
export function chipStatusOf(listing: StatusFields): ChipStatus | null {
  if (isReserved(listing)) return 'reserved'
  switch (listing.status) {
    case 'active': return 'available'
    case 'deactivated':
    case 'expired': return 'paused'
    case 'sold': return 'sold'
    case 'rented': return 'rented'
    default: return null // a draft or a listing waiting for payment has no chip
  }
}

/**
 * What the chip offers, in order. A sale closes as Vendida, a rental as
 * Alquilada, never the other. Reservada only while the server's
 * listingAvailability switch is on.
 */
export function statusOptions(current: ChipStatus, isRental: boolean, reservedOn: boolean): ChipStatus[] {
  const closed: ChipStatus = isRental ? 'rented' : 'sold'
  const reserved: ChipStatus[] = reservedOn || current === 'reserved' ? ['reserved'] : []
  if (current === 'available' || current === 'reserved') return ['available', ...reserved, 'paused', closed]
  if (current === 'paused') return ['available', ...reserved, 'paused']
  return ['available', ...reserved, current]
}

export type Step =
  | { command: 'listing.setStatus'; status: 'active' | 'deactivated' | 'sold' | 'rented'; expectedStatus: string }
  | { command: 'listing.setAvailability'; availability: 'available' | 'reserved'; expectedAvailability: 'available' | 'reserved' }

const STORED: Record<Exclude<ChipStatus, 'available' | 'reserved'>, 'deactivated' | 'sold' | 'rented'> = {
  paused: 'deactivated',
  sold: 'sold',
  rented: 'rented',
}

/** The commands that take a listing from what she sees to what she chose; [] when nothing changes. */
export function stepsFor(listing: StatusFields, to: ChipStatus): Step[] {
  const from = chipStatusOf(listing)
  if (!from || from === to) return []
  const active = from === 'available' || from === 'reserved'
  if (active) {
    if (to === 'available' || to === 'reserved') {
      return [{ command: 'listing.setAvailability', availability: to, expectedAvailability: from }]
    }
    return [{ command: 'listing.setStatus', status: STORED[to], expectedStatus: 'active' }]
  }
  // Paused or closed: back to active first.
  if (to === 'available' || to === 'reserved') {
    const back: Step = { command: 'listing.setStatus', status: 'active', expectedStatus: listing.status }
    return to === 'reserved'
      ? [back, { command: 'listing.setAvailability', availability: 'reserved', expectedAvailability: 'available' }]
      : [back]
  }
  return []
}

/** Choosing this asks first: closing the listing, or pausing one whose boost is live. */
export function asksFirst(to: ChipStatus, boostLive: boolean): 'close' | 'pauseBoost' | null {
  if (to === 'sold' || to === 'rented') return 'close'
  if (to === 'paused' && boostLive) return 'pauseBoost'
  return null
}

const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']

/** The day in Lima, 'YYYY-MM-DD'. */
function limaDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

/**
 * "Destacado · hasta el 7 ene" — the end date in Lima, never days counting
 * down (PUB-01, PAY-00). The year only when it is not this year's.
 */
export function boostUntilLine(until: Date, now: Date = new Date()): string {
  const [y, m, d] = limaDay(until).split('-').map(Number) as [number, number, number]
  const thisYear = Number(limaDay(now).slice(0, 4))
  return `Destacado · hasta el ${d} ${MONTHS_SHORT[m - 1]}${y !== thisYear ? ` ${y}` : ''}`
}
