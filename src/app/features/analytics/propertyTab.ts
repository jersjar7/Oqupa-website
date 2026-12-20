// NEG-07 — the arithmetic of Analítica → Propiedad, Comparar and Mercado.
// Only sums and ratios of numbers the server measured: nothing is estimated,
// and 0 stays 0 (ADR-053). A number the server did not send is null ("—").

import type { Block, Market, Marks, OwnerListing, PeriodKey, Series } from './types'
import { daysBetween } from './selectors'

export const MAX_COMPARE = 4

/**
 * "Se abrió, de cada 100 veces que se mostró" — one decimal. The single
 * formula for the listing's own page and Comparar, so the two always agree.
 * Never shown in the period: null (no rate), never 0.
 */
export function opensPer100(shown: number, seen: number): number | null {
  if (!(shown > 0)) return null
  return Math.round((seen / shown) * 1000) / 10
}

/** 7.5 → "7.5"; 0 → "0"; null → "—". */
export const per100Text = (v: number | null) => (v === null ? '—' : String(v))

/** The list of homes: newest first; one with no publication day last. */
export function newestFirst(listings: OwnerListing[]): OwnerListing[] {
  return [...listings].sort((a, b) => {
    if (!a.publishedDay !== !b.publishedDay) return a.publishedDay ? -1 : 1
    if (a.publishedDay && b.publishedDay && a.publishedDay !== b.publishedDay) return a.publishedDay < b.publishedDay ? 1 : -1
    return a.name.localeCompare(b.name)
  })
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().trim()

/** "Buscar una propiedad": the name shown or its facts line, ignoring accents and case. */
export function matchesQuery(listing: OwnerListing, shownName: string, query: string): boolean {
  const q = fold(query)
  if (!q) return true
  return fold(shownName).includes(q) || fold(listing.sub ?? '').includes(q)
}

/** "US$ 185,000" / "S/ 1,500". */
export function priceText(price: OwnerListing['price']): string | null {
  if (!price || !(price.amount > 0)) return null
  const symbol = price.currency === 'USD' ? 'US$' : price.currency === 'PEN' ? 'S/.' : null
  return symbol ? `${symbol} ${Math.round(price.amount).toLocaleString('en-US')}` : null
}

export interface CompareRow {
  listing: OwnerListing
  days: number | null
  shown: number
  seen: number
  per100: number | null
  saved: number | null
  whatsapp: number | null
  pricePerM2: number | null
}

/** Comparar opens on the 3 most opened in the period (ties: most shown). */
export function defaultCompareIds(listings: OwnerListing[], period: PeriodKey): string[] {
  return [...listings]
    .sort((a, b) => (b.totals?.[period]?.seen ?? 0) - (a.totals?.[period]?.seen ?? 0) || (b.totals?.[period]?.shown ?? 0) - (a.totals?.[period]?.shown ?? 0))
    .slice(0, 3)
    .map((l) => l.id)
}

/** One row per chosen listing, same period for all. */
export function compareRows(listings: OwnerListing[], ids: string[], period: PeriodKey): CompareRow[] {
  return ids.flatMap((id) => {
    const listing = listings.find((l) => l.id === id)
    if (!listing) return []
    const t = listing.totals?.[period]
    const shown = Number(t?.shown) || 0
    const seen = Number(t?.seen) || 0
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    return [{
      listing,
      days: listing.daysPublished,
      shown,
      seen,
      per100: opensPer100(shown, seen),
      saved: num(t?.saved),
      whatsapp: num(t?.whatsapp),
      pricePerM2: num(listing.pricePerM2),
    }]
  })
}

export type ComparePoint = { day: string } & Record<string, number | null | string>

/**
 * Las abrieron, por día, for the chosen listings on the same dates (the page
 * series' days). A day before a listing was published is null — not drawn —
 * never a 0.
 */
export function compareLines(listings: OwnerListing[], series: Series | undefined, block: Pick<Block, 'from' | 'to'>): ComparePoint[] {
  if (!series?.start) return []
  const days = daysBetween(series.start, block.to)
  const out: ComparePoint[] = []
  days.forEach((day, k) => {
    if (day < block.from) return
    const p: ComparePoint = { day }
    for (const l of listings) {
      const v = Array.isArray(l.seen) ? l.seen[k] : undefined
      p[l.id] = (l.publishedDay && day < l.publishedDay) || v === undefined ? null : v
    }
    out.push(p)
  })
  return out
}

export interface MarketRow {
  code: string
  name: string
  /** Median asking price per m², soles; null below the floor. */
  price: number | null
  homes: number | null
  newListings: number | null
  days: number | null
}

/**
 * Mercado por distrito for one side: districts with figures first (most homes
 * first), then those under the floor with "—". Only districts with a price are
 * coloured, in five steps from the lowest to the highest price.
 */
export function marketRows(market: Market | undefined, side: 'venta' | 'alquiler'): { rows: MarketRow[]; shaded: Record<string, number> } {
  if (!market || market.status !== 'ok') return { rows: [], shaded: {} }
  const rows: MarketRow[] = Object.entries(market.districts ?? {}).map(([code, d]) => {
    const s = d?.[side]
    if (!s || s.status !== 'ok') return { code, name: d?.name ?? code, price: null, homes: null, newListings: null, days: null }
    return {
      code,
      name: d.name ?? code,
      price: s.pricePerM2?.status === 'ok' ? s.pricePerM2.median : null,
      homes: s.homes,
      newListings: s.newListings,
      days: s.daysToClose?.status === 'ok' ? s.daysToClose.median : null,
    }
  })
  rows.sort((a, b) => {
    if ((a.homes === null) !== (b.homes === null)) return a.homes === null ? 1 : -1
    return (b.homes ?? 0) - (a.homes ?? 0) || a.name.localeCompare(b.name)
  })
  const priced = rows.filter((r) => r.price !== null)
  const lo = Math.min(...priced.map((r) => r.price as number))
  const hi = Math.max(...priced.map((r) => r.price as number))
  const shaded: Record<string, number> = {}
  // Steps 1–5 (the map colours by step / 5); one price alone is the middle step.
  for (const r of priced) shaded[r.code] = hi > lo ? 1 + Math.round((((r.price as number) - lo) / (hi - lo)) * 4) : 3
  return { rows, shaded }
}

export interface PriceChangeRow {
  day: string
  kind: 'start' | 'price-down' | 'price-up'
  /** Opens per day from this day to `until`, one decimal. */
  perDay: number
  days: number
  until: string
}

/**
 * Precio y búsquedas → Cambios de precio: the opens per day from the first day
 * shown (or publication) to each price change, then to the end of the period.
 * Only the days the series holds count.
 */
export function priceChangeRows(marks: Marks['list'], series: Series | undefined, block: Pick<Block, 'from' | 'to'>, publishedDay: string | null | undefined): PriceChangeRow[] {
  const changes = marks.filter((m) => (m.kind === 'price-down' || m.kind === 'price-up') && m.day >= block.from && m.day <= block.to)
    .sort((a, b) => (a.day < b.day ? -1 : 1))
  if (!changes.length || !series?.start) return []
  const all = daysBetween(series.start, block.to)
  const first = [block.from, series.start, publishedDay ?? ''].reduce((a, b) => (b > a ? b : a))
  const starts: Array<{ day: string; kind: PriceChangeRow['kind'] }> = [{ day: first, kind: 'start' }, ...changes.map((m) => ({ day: m.day, kind: m.kind as PriceChangeRow['kind'] }))]
  const out: PriceChangeRow[] = []
  starts.forEach((s, i) => {
    const next = starts[i + 1]?.day
    const days = all.map((day, k) => ({ day, k })).filter(({ day }) => day >= s.day && (!next || day < next) && day >= first)
    if (!days.length) return
    const seen = days.reduce((t, { k }) => t + (series.seen[k] ?? 0), 0)
    out.push({ day: s.day, kind: s.kind, perDay: Math.round((seen / days.length) * 10) / 10, days: days.length, until: days[days.length - 1]!.day })
  })
  return out
}
