// DISC-37 — one house, one pin on the website (concept w-pinsel, w-listing,
// m-w-pinsel, m-w-listing, m-w-offerers, m-w-offerclosed; platform spec 02 §2,
// ADR-070 #18, ADR-094).
//
// A listing is an OFFER on a house. The server (LST-02, deriveHouse) keeps
// `houses/{houseId}`: per side «Lo ofrecen N» and «Desde …» (the cheapest
// offer in its own currency, never a bait price) and every offer, so the
// cards can be listed equal, newest first. The website only READS it — behind
// the rules flag `sharedHousesRead` and the website switch `webSharedHouses`.
// With either off, or the read refused, every function here leaves the page
// exactly as it was.
//
// Pure: no Firebase, so each rule has one test.
import { CURRENCY_SYMBOLS, type Currency, type RentalDurationType } from '@/types/enums'
import { getPriceSuffix } from '@/lib/formatters'
import { isBoostLive } from '@/lib/boostState'
import type { Listing } from '@/types/listing'
import type { HouseOnPin, ListingWithProperty } from '@/types/explore'

/** The website's own switch (config/capabilities). Off: Explorar and the listing page as before. */
export const SHARED_HOUSES_SWITCH = 'webSharedHouses'

export type HouseSide = 'venta' | 'alquiler'

export interface HousePrice {
  amount: number
  currency: Currency
}

export interface HouseOffer {
  operationType: HouseSide
  price: HousePrice | null
  /** Server milliseconds the offer reached the house — never the phone's clock. */
  publishedAt: number
  onPin: boolean
}

export interface HouseSideSummary {
  onPinCount: number
  minPrice: HousePrice | null
  anyBoosted: boolean
  newestPublishedAt: number | null
}

export interface HouseDoc {
  id: string
  status: 'open' | 'closed'
  /** PUB-21b: a «se vendió» claim running (LST-03): when it ends and its side — never who made it. */
  soldClaim?: { deadline: number; side: HouseSide }
  leadListingId: string | null
  offers: Record<string, HouseOffer>
  summary: { venta: HouseSideSummary | null; alquiler: HouseSideSummary | null }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

export const sideOf = (operationType: string | undefined): HouseSide => (operationType === 'alquiler' ? 'alquiler' : 'venta')

function priceOf(v: unknown): HousePrice | null {
  if (!isObj(v) || !isNum(v['amount']) || v['amount'] <= 0) return null
  return v['currency'] === 'USD' || v['currency'] === 'PEN' ? { amount: v['amount'], currency: v['currency'] } : null
}

function summaryOf(v: unknown): HouseSideSummary | null {
  if (!isObj(v) || !isNum(v['onPinCount'])) return null
  return {
    onPinCount: v['onPinCount'],
    minPrice: priceOf(v['minPrice']),
    anyBoosted: v['anyBoosted'] === true,
    newestPublishedAt: isNum(v['newestPublishedAt']) ? v['newestPublishedAt'] : null,
  }
}

/**
 * The public facts of `houses/{id}` the website uses — nothing else is kept
 * (no account keys). Null when the document cannot be read as a house.
 */
export function parseHouse(id: string, data: unknown): HouseDoc | null {
  if (!isObj(data)) return null
  const status = data['status']
  if ((status !== 'open' && status !== 'closed') || !isObj(data['offers']) || !isObj(data['summary'])) return null
  const offers: Record<string, HouseOffer> = {}
  for (const [offerId, raw] of Object.entries(data['offers'])) {
    if (!isObj(raw) || !isNum(raw['publishedAt'])) continue
    offers[offerId] = {
      operationType: sideOf(raw['operationType'] as string | undefined),
      price: priceOf(raw['price']),
      publishedAt: raw['publishedAt'],
      onPin: raw['onPin'] === true,
    }
  }
  const summary = data['summary']
  const claim = claimOf(data['soldClaim'])
  return {
    id,
    status,
    ...(claim ? { soldClaim: claim } : {}),
    leadListingId: typeof data['leadListingId'] === 'string' ? data['leadListingId'] : null,
    offers,
    summary: { venta: summaryOf(summary['venta']), alquiler: summaryOf(summary['alquiler']) },
  }
}

function millisOf(v: unknown): number | null {
  if (isNum(v)) return v
  if (isObj(v) && typeof v['toMillis'] === 'function') {
    const ms = (v['toMillis'] as () => unknown)()
    return isNum(ms) ? ms : null
  }
  return null
}

function claimOf(v: unknown): HouseDoc['soldClaim'] | null {
  if (!isObj(v)) return null
  const deadline = millisOf(v['deadline'])
  return deadline === null ? null : { deadline, side: sideOf(v['operationType'] as string | undefined) }
}

/**
 * PUB-21b (A17 w-listing-soldclaim, spec 02 §4.3 #3): while one offerer's
 * «se vendió» waits for the others, buyers read this line above the photos;
 * contact stays. Its own side only; gone at the deadline or once answered.
 */
export function soldClaimLine(house: HouseDoc | null | undefined, side: HouseSide, now: number = Date.now()): string | null {
  const c = house?.status === 'open' ? house.soldClaim : undefined
  if (!c || c.side !== side || now >= c.deadline) return null
  return side === 'alquiler' ? 'Un anunciante indica que ya se alquiló' : 'Un anunciante indica que ya se vendió'
}

/** The side's offers on the pin, newest first; the same time in id order (the server's rule). */
export function offerCardIds(house: HouseDoc, side: HouseSide): string[] {
  return Object.entries(house.offers)
    .filter(([, o]) => o.onPin && o.operationType === side)
    .sort(([ai, a], [bi, b]) => b.publishedAt - a.publishedAt || (ai < bi ? -1 : ai > bi ? 1 : 0))
    .map(([offerId]) => offerId)
}

/** A house shows as shared on this side: open, two or more offers on its pin. */
function sharedSide(house: HouseDoc | null | undefined, side: HouseSide): HouseSideSummary | null {
  if (!house || house.status !== 'open') return null
  const s = house.summary[side]
  return s && s.onPinCount >= 2 ? s : null
}

/**
 * The houses worth reading for Explorar: those two loaded offers of one side
 * sit on. Every listing gets a house of its own once LST-02b runs; reading
 * only the shared ones keeps Explorar at today's cost.
 */
export function houseIdsWorthReading(items: ListingWithProperty[]): string[] {
  const seen = new Map<string, number>()
  for (const { listing } of items) {
    if (!listing.houseId) continue
    const key = `${listing.houseId}|${sideOf(listing.operationType)}`
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  const ids = new Set<string>()
  for (const [key, n] of seen) if (n >= 2) ids.add(key.split('|')[0]!)
  return [...ids].sort()
}

/**
 * One item per shared house and side (spec 02 §2.4), in the place of its first
 * offer; every other item untouched. The item that stands for the house is a
 * boosted offer if any (the pin is gold), else the lead, else the newest
 * present. It carries the house's «Lo ofrecen N» and «Desde».
 */
export function collapseSharedHouses(
  items: ListingWithProperty[],
  houses: ReadonlyMap<string, HouseDoc>,
): ListingWithProperty[] {
  if (houses.size === 0) return items
  const slots: (ListingWithProperty | string)[] = []
  const groups = new Map<string, { house: HouseDoc; summary: HouseSideSummary; cards: string[]; members: ListingWithProperty[] }>()
  for (const item of items) {
    const { houseId } = item.listing
    const house = houseId ? houses.get(houseId) : undefined
    const side = sideOf(item.listing.operationType)
    const summary = sharedSide(house, side)
    const cards = house && summary ? offerCardIds(house, side) : []
    if (!house || !summary || !cards.includes(item.listing.id)) {
      slots.push(item)
      continue
    }
    const key = `${house.id}|${side}`
    const group = groups.get(key)
    if (group) group.members.push(item)
    else {
      groups.set(key, { house, summary, cards, members: [item] })
      slots.push(key)
    }
  }
  return slots.map((slot) => {
    if (typeof slot !== 'string') return slot
    const { house, summary, cards, members } = groups.get(slot)!
    const stand =
      members.find((m) => isBoostLive(m.listing)) ??
      members.find((m) => m.listing.id === house.leadListingId) ??
      [...members].sort((a, b) => cards.indexOf(a.listing.id) - cards.indexOf(b.listing.id))[0]!
    const onPin: HouseOnPin = { id: house.id, count: summary.onPinCount, minPrice: summary.minPrice, newestAt: summary.newestPublishedAt }
    return { ...stand, house: onPin }
  })
}

export interface SharedView {
  side: HouseSide
  /** The offers to show as equal cards, newest first. */
  cardIds: string[]
  minPrice: HousePrice | null
  newestAt: number | null
  /** This offer is closed while others still offer the house (m-w-offerclosed). */
  offerClosed: boolean
}

/**
 * What the listing page shows for one offer. Shared: the offer is on a shared
 * pin. Offer closed: it was sold or rented by its own publisher while others
 * still offer the house — the page must not say the house sold (02 §4.3 #18).
 * Null: today's page.
 */
export function sharedViewOf(listing: Pick<Listing, 'id' | 'houseId' | 'operationType' | 'status'>, house: HouseDoc | null): SharedView | null {
  if (!house || !listing.houseId || listing.houseId !== house.id || house.status !== 'open') return null
  const side = sideOf(listing.operationType)
  const summary = house.summary[side]
  const cardIds = offerCardIds(house, side)
  const base = { side, cardIds, minPrice: summary?.minPrice ?? null, newestAt: summary?.newestPublishedAt ?? null }
  if (cardIds.includes(listing.id)) return cardIds.length >= 2 ? { ...base, offerClosed: false } : null
  if ((listing.status === 'sold' || listing.status === 'rented') && cardIds.length >= 1) return { ...base, offerClosed: true }
  return null
}

const DAY = 86_400_000

/** "hace 2 días" — each offerer's time, on its own line (concept w-listing). */
export function offerAgo(ms: number | null | undefined, now: number = Date.now()): string | null {
  if (!isNum(ms)) return null
  const days = Math.floor((now - ms) / DAY)
  if (days <= 0) return 'hoy'
  if (days === 1) return 'ayer'
  if (days < 30) return `hace ${days} días`
  const months = Math.floor(days / 30)
  if (months < 12) return `hace ${months} ${months === 1 ? 'mes' : 'meses'}`
  return 'hace más de un año'
}

const amountText = (n: number) => n.toLocaleString('es-PE')

/**
 * "De US$ 182,000 a 185,000" (m-w-listing's «Lo ofrecen 2» row). One price
 * when they are all equal; null when the offers are in different currencies
 * (the row then says only «Lo ofrecen N»).
 */
export function offersPriceRange(prices: HousePrice[], operationType: string, rental?: RentalDurationType): string | null {
  if (prices.length === 0) return null
  const currency = prices[0]!.currency
  if (prices.some((p) => p.currency !== currency)) return null
  const amounts = prices.map((p) => p.amount)
  const lo = Math.min(...amounts)
  const hi = Math.max(...amounts)
  const suffix = getPriceSuffix(operationType, rental)
  const text = lo === hi ? `${CURRENCY_SYMBOLS[currency]} ${amountText(lo)}` : `De ${CURRENCY_SYMBOLS[currency]} ${amountText(lo)} a ${amountText(hi)}`
  return suffix ? `${text} ${suffix}` : text
}
