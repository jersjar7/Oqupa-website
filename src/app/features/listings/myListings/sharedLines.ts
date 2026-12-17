// PUB-23 — the lines of a shared house in Mis propiedades, as pure rules:
//
//   «Confirmada hace 3 días»   under the status chip (concept w-misprops). The
//                              latest of: the shared-house question answered
//                              (`availabilityConfirmedAt`, LST-03, any channel),
//                              the Reservada re-confirmed (LST-12), publishing.
//   «Lo ofrecen 2»             how many offer the same house on her side (the
//                              house's own count, LST-02), as the app draws it.
//   The email's links          (functions lib/shared-check-email.js):
//                              SÍ  ?sigue={id}.{token}&estado={listingId}
//                              NO  ?estado={listingId}
//                              Opening one never answers by itself: SÍ is sent
//                              by the page for the signed-in person (the server
//                              checks the link is hers); NO opens the status menu.
// No Firebase, no React.
import type { Gender } from '@/app/components/ui/StatusChip'

export const SIGUE_PARAM = 'sigue'
export const ESTADO_PARAM = 'estado'

const LINK_RE = /^[0-9a-f]{20}\.[0-9a-f]{32}$/
const LISTING_ID_RE = /^[A-Za-z0-9_-]{1,64}$/

type Dates = {
  createdAt?: Date
  publishedAt?: Date
  availabilityConfirmedAt?: Date
  reservedConfirmedAt?: Date
  reservedAt?: Date
}

const valid = (d: Date | undefined): d is Date => d instanceof Date && !Number.isNaN(d.getTime()) && d.getTime() > 0

/** When the publisher last said it is still on offer; null when nothing is known. */
export function confirmedAtOf(l: Dates): Date | null {
  const known = [l.availabilityConfirmedAt, l.reservedConfirmedAt, l.reservedAt, l.publishedAt ?? l.createdAt].filter(valid)
  if (known.length === 0) return null
  return new Date(Math.max(...known.map((d) => d.getTime())))
}

/** The day in Lima as a day number (Lima has no summer time: UTC−5). */
function limaDayNumber(d: Date): number {
  return Math.floor((d.getTime() - 5 * 3600 * 1000) / (24 * 3600 * 1000))
}

/** «Confirmada hace 3 días» / «Confirmado hoy» — agrees with the type; Lima days. */
export function confirmedLine(at: Date | null, gender: Gender, now: Date = new Date()): string | null {
  if (!at) return null
  const word = gender === 'm' ? 'Confirmado' : 'Confirmada'
  const days = limaDayNumber(now) - limaDayNumber(at)
  if (days <= 0) return `${word} hoy`
  return `${word} hace ${days} ${days === 1 ? 'día' : 'días'}`
}

type HouseLike = { summary?: Partial<Record<'venta' | 'alquiler', { onPinCount?: unknown } | null>> } | null | undefined

/** How many offer the house on this side (on the pin). 0 when unknown. */
export function offersOnSide(house: HouseLike, operationType: string): number {
  const side = operationType === 'alquiler' ? 'alquiler' : 'venta'
  const n = house?.summary?.[side]?.onPinCount
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0
}

export type EmailLink =
  | { kind: 'si'; link: string; listingId: string }
  | { kind: 'bad'; listingId: string | null }
  | { kind: 'no'; listingId: string }

/** What the email's link in the address asks for, or null when there is none. */
export function emailLinkOf(params: URLSearchParams): EmailLink | null {
  const rawId = params.get(ESTADO_PARAM)
  const listingId = rawId && LISTING_ID_RE.test(rawId) ? rawId : null
  const sigue = params.get(SIGUE_PARAM)
  if (sigue !== null) {
    return LINK_RE.test(sigue) && listingId ? { kind: 'si', link: sigue, listingId } : { kind: 'bad', listingId }
  }
  return listingId ? { kind: 'no', listingId } : null
}
