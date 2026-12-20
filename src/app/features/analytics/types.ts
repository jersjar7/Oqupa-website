// ADR-058 — ownerAnalytics/{uid}, built nightly by the buildOwnerAnalytics
// Cloud Function (oqupa/functions/lib/owner-analytics.js). The page never
// computes a number of its own beyond sums over these days: the server decides
// what counts and when there is not enough data.

export type Status =
  | 'ok' | 'not-recorded' | 'too-few' | 'too-few-owners' | 'too-few-peers' | 'too-few-peer-vistas'
  | 'needs-area' | 'needs-price'

export interface Totals {
  shown: number
  seen: number
  contacts: number
  saved: number
  /** null until WhatsApp taps are recorded. */
  whatsapp: number | null
}

export interface Thin {
  status: Exclude<Status, 'ok'>
  n?: number
  min?: number
  since?: string | null
}

/** cells: 84 numbers, index = day * 12 + slot (Monday = 0, slot = two hours). */
export type Heat = Thin | { status: 'ok'; n: number; cells: number[]; best: { day: number; slot: number } }

export type Sources =
  | (Thin & { kind?: 'via' | 'platform' })
  | { status: 'ok'; kind: 'via' | 'platform'; n: number; parts: Record<string, number> }

/**
 * NEG-06 — the same places in opens, so the rows add up to "Las abrieron":
 * a district (or a place outside Piura) only once 3 people opened from it
 * (AN-00); every other located open merged in `other`; the rest `none`.
 * Missing on records built before NEG-06.
 */
export interface PlaceOpens {
  districts: Record<string, number>
  away: Record<string, number>
  other: number
  none: number
}

/**
 * PE-08 (ADR-096) — the same places in three parts, framed on the listings'
 * departamento: its districts, the rest of Peru by departamento (never its
 * districts), outside Peru as one line. A place under 3 people is merged into
 * `otherDistricts` / `otherDepartments` (themselves only from 3 people).
 * `opens` only on the owner page. Missing on records built before PE-08.
 */
export interface PlaceNationalCounts {
  districts: Record<string, number>
  otherDistricts: number
  departments: Record<string, number>
  otherDepartments: number
  abroad: number
  away: Record<string, number>
}
export interface PlaceNational extends PlaceNationalCounts {
  /** The departamento the map is framed on ('PE20'). */
  frame: string
  opens?: PlaceNationalCounts & { none: number }
}

export type Places =
  | (Thin & { opens?: PlaceOpens; national?: PlaceNational })
  | { status: 'ok'; n: number; districts: Record<string, number>; away: Record<string, number>; since: string; opens?: PlaceOpens; national?: PlaceNational }

/** NEG-06 Mapa · calor — map searches per district, all of Oqupa, districts under 3 left out. */
export type Looked = Thin | { status: 'ok'; n: number; districts: Record<string, number> }

export interface Marks {
  status: 'ok'
  list: Array<{ day: string; kind: 'price-down' | 'price-up' | 'photos'; listingId: string }>
  pricesSince: string | null
  photosSince: string | null
}

export type Zone =
  | Thin
  | {
      status: 'ok'; n: number; mine: number; median: number; step: number; pct: number
      bins: Array<{ from: number; count: number }>; district: string | null; usdRate: number
    }

export type Compare = Thin | { status: 'ok'; n: number; tenths: number; district: string | null }
export type DaysToClose = Thin | { status: 'ok'; n: number; area: 'district' | 'province'; median: number }
export type ContactRate = Thin | { status: 'ok'; n: number; mine: number; zone: number }
export interface DemandDistrict {
  district: string
  searches: number
  listings: number
  /** Searches per listing published; null when nobody publishes there. */
  perListing: number | null
}
/** count null: fewer than 5 searches, shown as «menos de 5» (never one person's search). */
export interface PriceRange { from: number; to: number | null; count: number | null }
export type Demand = Thin | {
  status: 'ok'; n: number; side: 'venta' | 'alquiler'; topRange: [number, number | null] | null; districts: DemandDistrict[]
  /** NEG-07 Precio y búsquedas: the district's searches by the price range filtered (missing on older records). */
  ranges?: PriceRange[]
  /** Searches with no price filter; null under 5. */
  noPrice?: number | null
}

/** NEG-07 Frente a casas parecidas: opens per 100 showings, this listing's and the middle half (whole numbers) of at least 10 similar homes'. */
export type OpenRate = Thin | { status: 'ok'; n: number; mine: number | null; low: number; high: number }

/**
 * NEG-08 «Lo que tiene»: the band half of the most-opened similar homes reach
 * (photos, words, características; null when it would not hide among the homes
 * on the map — then no comparison), this listing's own figures, and whether it
 * states its price, m² and rooms (rooms null for a type without them). No count
 * of homes is ever sent (hostile review). Counts and facts only, never a score.
 */
export type Features = { status: 'too-few' | 'too-few-owners'; min?: number } | {
  status: 'ok'
  photos: { mine: number; typical: number | null }
  words: { mine: number; typical: number | null }
  amenities: { mine: number; typical: number | null }
  has: { price: boolean; area: boolean; rooms: boolean | null }
}

/** NEG-07 Mercado por distrito (marketStats/current, copied by the server with only what passed 5 homes from 3 accounts). */
export type MarketFigure = { status: 'ok'; median: number } | { status: 'too-few' }
export type MarketSide =
  | { status: 'too-few' }
  | { status: 'ok'; homes: number; newListings: number; pricePerM2: MarketFigure; daysToClose: MarketFigure }
export type Market =
  | { status: 'not-recorded' }
  | {
      status: 'ok'
      day: string | null
      newListingsWindow: { from: string; to: string } | null
      closesWindow: { from: string; to: string } | null
      thresholds: { homes: number; accounts: number }
      districts: Record<string, { name: string; venta: MarketSide; alquiler: MarketSide }>
    }

/** A line the server hides under 3 people: null («menos de 3»), never shown as 0. */
type Line = number | null

/**
 * PUB-38 (spec 04 §4.9) — one listing's map searches over the period.
 * `included` and `almost` are totals, any value (a counted 0 stays 0). What
 * people asked for (`almostBy`, `lacks`, `used`) only with 3 people with an
 * account, each line 3 people, and for the 30 and 90 days only.
 */
export type SearchDetail<T> = { status: 'too-few'; min?: number } | { status: 'longer-period'; min?: number } | ({ status: 'ok' } & T)
export interface AlmostBy {
  price: Line; priceMin: Line; type: Line; bedrooms: Line; rental: Line; publishedBy: Line
  priceGaps: { g5: Line; g10: Line; g20: Line; gMore: Line }
}
export interface UsedFilters {
  price: { none: Line; near: Line; far: Line; floor: Line }
  /** `any` and "1".."10" (bedrooms or more); a number under 3 is left out by the server. */
  bedrooms: Record<string, Line>
  types: { any: Line; some: Line }
  publishedBy: Line
  rental: Line
}
export interface MapSearchesOk {
  status: 'ok'
  since: string
  included: number
  almost: number
  almostBy: SearchDetail<AlmostBy>
  lacks: Array<{ filter: 'bedrooms'; min: number; searches: number }>
  used: SearchDetail<UsedFilters>
  similar: { status: 'too-few'; min?: number } | { status: 'ok'; searches: number }
}
export type MapSearches = { status: 'not-recorded' } | MapSearchesOk

/** PUB-38: map searches that showed the listing, and that almost did, per day on the series' days. */
export interface SearchSeries { start: string; included: number[]; almost: number[] }

export interface Block {
  from: string
  to: string
  totals: Totals
  /** null when the period before started before counting began. */
  previous: Totals | null
  heat: Heat
  sources: Sources
  places: Places
  marks: Marks
  /** The all-listings page only (NEG-06). */
  looked?: Looked
  /** Per listing only (the all-listings page shows the featured listing's). */
  demand?: Demand
  /** When WhatsApp taps started being recorded inside this period. */
  whatsappFrom?: string
  // Per listing only:
  zone?: Zone
  compare?: Compare
  daysToClose?: DaysToClose
  contactRate?: ContactRate
  openRate?: OpenRate
  /** NEG-08; missing on records built before it. */
  features?: Features
  /** PUB-38; missing on records built before it. */
  mapSearches?: MapSearches
}

export type NoteKind =
  | { kind: 'ok' }
  | { kind: 'closed' }
  | { kind: 'inactive' }
  | { kind: 'no-views'; days: number }
  | { kind: 'price-above'; pct: number }
  | { kind: 'few-photos'; photos: number }

/** Parallel daily arrays from `start` (the first counted day, or 90 days back) to the day before today. */
export interface Series {
  start: string
  shown: number[]
  seen: number[]
  contacts: number[]
}

export interface OwnerListing {
  id: string
  name: string
  sub: string
  propertyType: string | null
  operationType: string | null
  status: string
  district: string | null
  publishedDay: string | null
  daysPublished: number | null
  photoCount: number
  photoKey: string | null
  saves: number
  /** NEG-07: saves and WhatsApp per period (missing on records built before; WhatsApp null before it was recorded). */
  totals: Record<PeriodKey, { shown: number; seen: number; contacts: number; saved?: number; whatsapp?: number | null }>
  /** NEG-07 Comparar: the listing's own asking price, and per m² in soles (null without m² or a usable price). */
  price?: { amount: number; currency: string } | null
  pricePerM2?: number | null
  /** The asking price in soles at the build's dollar rate (the searched price ranges are in soles). */
  pricePen?: number | null
  /** Vistas per day on the page series' days — the sparkline. */
  seen: number[]
  note: NoteKind
}

export type PeriodKey = '7' | '30' | '90'

/** ownerAnalytics/{uid}: the page. */
export interface OwnerAnalytics {
  ownerId: string
  today: string
  dataTo: string
  builtAt?: { toDate(): Date } | Date | null
  countingSince: Record<string, string | null>
  thresholds: Record<string, number>
  featuredListingId: string | null
  series: Series
  listings: OwnerListing[]
  periods: Record<PeriodKey, Block>
  /** NEG-07 Mercado por distrito; missing on pages built before it. */
  market?: Market
}

/** ownerListingAnalytics/{listingId}: one listing. */
export interface ListingAnalytics {
  listingId: string
  ownerId: string
  today: string
  series: Series
  /** PUB-38; missing on records built before it. */
  searchSeries?: SearchSeries
  periods: Record<PeriodKey, Block>
}
