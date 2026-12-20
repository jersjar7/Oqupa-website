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

// --- PUB-21b: who else offers it (E18 «Lo ofrecen 2 · Miguel y tú», E19) -----

type PriceLike = { amount: number; currency: string } | null | undefined

function moneyOf(price: PriceLike, operationType: string | undefined): string | null {
  if (!price || typeof price.amount !== 'number' || !Number.isFinite(price.amount) || price.amount <= 0) return null
  const symbol = price.currency === 'USD' ? 'US$' : price.currency === 'PEN' ? 'S/.' : null
  if (!symbol) return null
  return `${symbol} ${price.amount.toLocaleString('en-US')}${operationType === 'alquiler' ? ' al mes' : ''}`
}

const withPrice = (who: string, price: PriceLike, operationType: string | undefined) => {
  const m = moneyOf(price, operationType)
  return m ? `${who} · ${m}` : who
}

export interface OtherOfferer {
  kind: 'asesor' | 'company' | 'owner'
  /** «Miguel Castro», «Sol del Norte», «Dueño directo» — a private owner is never named. */
  name: string
  /** In «Miguel y tú». */
  short: string
  /** «Asesor independiente · US$ 99,000». */
  line: string
  /** Ver perfil: the asesor's public page (by uid), or the inmobiliaria's. */
  uid: string | null
  inmId: string | null
}

type OffererFields = { role?: string; ownerDisplayName?: string; ownerId?: string; inmId?: string | null; price?: PriceLike; operationType?: string }

const tidy = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)

/** Another offer on her house, as Mis propiedades names it (concept E19). */
export function offererOf(l: OffererFields): OtherOfferer {
  if (l.inmId) {
    const name = tidy(l.ownerDisplayName) || 'Inmobiliaria'
    return { kind: 'company', name, short: name, line: withPrice('Inmobiliaria', l.price, l.operationType), uid: null, inmId: l.inmId }
  }
  if (l.role === 'realtor') {
    const name = tidy(l.ownerDisplayName) || 'Asesor'
    return {
      kind: 'asesor', name, short: name.split(' ')[0]!, line: withPrice('Asesor independiente', l.price, l.operationType),
      uid: l.ownerId ?? null, inmId: null,
    }
  }
  return { kind: 'owner', name: 'Dueño directo', short: 'el dueño', line: withPrice('Dueño directo', l.price, l.operationType), uid: null, inmId: null }
}

/** «Miguel y tú» — the others first, at most two by name. */
export function offeredByLine(shorts: string[]): string | null {
  if (shorts.length === 0) return null
  if (shorts.length === 1) return `${shorts[0]} y tú`
  if (shorts.length === 2) return `${shorts[0]}, ${shorts[1]} y tú`
  return `${shorts[0]}, ${shorts[1]}, tú y ${shorts.length - 2} más`
}

/** Her own row in «Quiénes la ofrecen»: «Dueño directo · US$ 96,000». */
export function yourLine(l: Pick<OffererFields, 'role' | 'price' | 'operationType'>): string {
  return withPrice(l.role === 'realtor' ? 'Asesor independiente' : 'Dueño directo', l.price, l.operationType)
}

// --- PUB-21b: «¿Sigue disponible?» waiting for her answer (E18) -------------

type CheckNotice = { type: string; createdAt: Date; data: Record<string, unknown> }
type CheckedListing = { id: string; status: string; availability?: string; operationType?: string; availabilityConfirmedAt?: Date }

const CHECK_DAYS = { venta: 30, alquiler: 14 } as const

/**
 * The offer whose «¿Sigue disponible?» (the server's sharedHouseCheck notice,
 * LST-03) she has not answered yet: the newest question, on an available
 * offer of hers, newer than her last answer (`availabilityConfirmedAt`,
 * written by every channel) and younger than its period — after that the next
 * question replaces it. Null when none.
 */
export function pendingCheck(listings: CheckedListing[], notices: CheckNotice[], now: Date = new Date()): string | null {
  const byId = new Map(listings.map((l) => [l.id, l]))
  const asked = notices
    .filter((n) => n.type === 'sharedHouseCheck' && typeof n.data.listingId === 'string' && valid(n.createdAt))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  for (const n of asked) {
    const l = byId.get(n.data.listingId as string)
    if (!l || l.status !== 'active' || l.availability === 'reserved') continue
    const days = CHECK_DAYS[l.operationType === 'alquiler' ? 'alquiler' : 'venta']
    if (now.getTime() - n.createdAt.getTime() > days * 24 * 3600 * 1000) continue
    const answered = l.availabilityConfirmedAt
    if (valid(answered) && answered.getTime() >= n.createdAt.getTime()) continue
    return l.id
  }
  return null
}

type HouseOffersLike = {
  offers?: Record<string, { operationType: 'venta' | 'alquiler'; publishedAt: number }>
  offerers?: Record<string, OtherOfferer>
} | null | undefined

/** The other offers on the pin on her side, newest first (only those that could be read). */
export function othersOn(house: HouseOffersLike, listingId: string, operationType: string): OtherOfferer[] {
  if (!house?.offers || !house.offerers) return []
  const side = operationType === 'alquiler' ? 'alquiler' : 'venta'
  const read = house.offerers
  return Object.entries(house.offers)
    .filter(([id, o]) => id !== listingId && o.operationType === side && read[id])
    .sort(([, a], [, b]) => b.publishedAt - a.publishedAt)
    .map(([id]) => read[id]!)
}
