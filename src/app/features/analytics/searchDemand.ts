// NEG-38 — «Qué buscan» (board w-an-demand): the sums and words behind the
// view. Everything comes from PUB-38's nightly record (spec 04 §4.9): the
// page only adds days into weeks and turns the server's lines into words. A
// line the server hid (null, under 3 people) is left out, never shown as 0.
// No saved searches and no alerts (ADR-085).

import type { AlmostBy, MapSearches, MapSearchesOk, Marks, PeriodKey, SearchSeries, UsedFilters } from './types'
import { daysBetween } from './selectors'
import { fmt, pronoun, shortDay, TYPE_PLURAL } from './words'

/** PUB-38's server switch (F-07, off): the map searches per listing are only counted while it is on. */
export const SEARCH_DEMAND_SWITCH = 'listingSearchDemand'

export interface Row { label: string; n: number }
export interface Group { label: string; rows: Row[] }
export interface Week { from: string; searches: number }

const shift = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The series as day → searches that showed it. */
function byDay(s: SearchSeries): Map<string, number> {
  const days = daysBetween(s.start, shift(s.start, s.included.length - 1))
  return new Map(days.map((d, k) => [d, Number(s.included[k]) || 0]))
}

/**
 * Searches that showed it, in whole weeks ending on the last counted day, from
 * the day it was published (or the series' first day). A short first week is
 * left out: a part-week next to whole ones would read as a drop.
 */
export function weeklySearches(s: SearchSeries | undefined, publishedDay: string | null | undefined, since?: string | null): Week[] {
  if (!s || !Array.isArray(s.included) || s.included.length === 0) return []
  const counts = byDay(s)
  const last = shift(s.start, s.included.length - 1)
  // Days before searches were first compared are "not counted", never "nobody searched" (privacy review #2).
  const first = [s.start, publishedDay, since].filter((d): d is string => !!d).sort().pop()!
  const out: Week[] = []
  for (let end = last; shift(end, -6) >= first; end = shift(end, -7)) {
    const from = shift(end, -6)
    let n = 0
    for (const d of daysBetween(from, end)) n += counts.get(d) ?? 0
    out.unshift({ from, searches: n })
  }
  return out
}

/** The last price drop with a whole week counted on each side, or null. */
export function priceDrop(s: SearchSeries | undefined, marks: Marks['list'] | undefined): { day: string; diff: number } | null {
  if (!s || !Array.isArray(s.included) || s.included.length === 0) return null
  const counts = byDay(s)
  const last = shift(s.start, s.included.length - 1)
  const drops = (marks ?? []).filter((m) => m.kind === 'price-down' && shift(m.day, -7) >= s.start && shift(m.day, 6) <= last)
  const m = drops[drops.length - 1]
  if (!m) return null
  const sum = (from: string, to: string) => daysBetween(from, to).reduce((t, d) => t + (counts.get(d) ?? 0), 0)
  const after = sum(m.day, shift(m.day, 6))
  const before = sum(shift(m.day, -7), shift(m.day, -1))
  // Two tiny weeks make an exact small difference: said only with 3 searches each (privacy review #3).
  if (after < 3 || before < 3) return null
  return { day: m.day, diff: after - before }
}

/** «El 17 nov bajó de precio: esa semana salió en 11 búsquedas más.» */
export function priceDropLine(s: SearchSeries | undefined, marks: Marks['list'] | undefined): string | null {
  const d = priceDrop(s, marks)
  if (!d) return null
  const head = `El ${shortDay(d.day)} bajó de precio: esa semana salió en`
  if (d.diff === 0) return `${head} tantas búsquedas como la anterior.`
  const n = Math.abs(d.diff)
  return `${head} ${n} ${n === 1 ? 'búsqueda' : 'búsquedas'} ${d.diff > 0 ? 'más' : 'menos'}.`
}

const shown = (rows: Array<[string, number | null | undefined]>): Row[] =>
  rows.filter((r): r is [string, number] => typeof r[1] === 'number').map(([label, n]) => ({ label, n }))

/** «Qué filtraron»: the filters the people whose searches showed it used, as drawn (Dormitorios, Tope de precio). */
export function filteredGroups(used: UsedFilters): Group[] {
  const beds = Object.entries(used.bedrooms ?? {})
    .filter(([k]) => /^\d+$/.test(k))
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([k, v]): [string, number | null] => [`${k} o más`, v])
  const groups: Group[] = [
    { label: 'Dormitorios', rows: shown([['Sin filtro', used.bedrooms?.any], ...beds]) },
    { label: 'Tope de precio', rows: shown([['Sin tope', used.price?.none], ['Hasta 10% sobre tu precio', used.price?.near], ['Más de 10% sobre tu precio', used.price?.far]]) },
    { label: 'Tipo', rows: shown([['Cualquier tipo', used.types?.any], ['Eligieron un tipo', used.types?.some]]) },
    { label: 'Otros filtros', rows: shown([['Precio mínimo', used.price?.floor], ['Publicado por', used.publishedBy], ['Plazo', used.rental]]) },
  ]
  return groups.filter((g) => g.rows.length > 0)
}

/** «Casi la incluyen»: what alone left it out — a price cap by how far under its price, the bedrooms asked for. */
export function almostRows(by: AlmostBy, lacks: MapSearchesOk['lacks']): Row[] {
  const g = by.priceGaps ?? { g5: null, g10: null, g20: null, gMore: null }
  const gaps = shown([
    ['Tope hasta 5% bajo tu precio', g.g5],
    ['Tope de 5% a 10% bajo tu precio', g.g10],
    ['Tope de 10% a 20% bajo tu precio', g.g20],
    ['Tope más de 20% bajo tu precio', g.gMore],
  ])
  const beds = shown((lacks ?? []).filter((x) => x.filter === 'bedrooms').sort((a, b) => a.min - b.min).map((x) => [`${x.min} dormitorios o más`, x.searches]))
  return [
    ...(gaps.length ? gaps : shown([['Tope de precio más bajo que el tuyo', by.price]])),
    ...shown([['Precio mínimo más alto que el tuyo', by.priceMin], ['Otro tipo de propiedad', by.type]]),
    ...(beds.length ? beds : shown([['Más dormitorios', by.bedrooms]])),
    ...shown([['Otro plazo', by.rental], ['Publicado por: otro', by.publishedBy]]),
  ]
}

/**
 * On the 90 days, a line is said only when the 30 days cannot be subtracted
 * from it to name 1 or 2 people (each person counts once in 90 days, so 90
 * minus 30 is the people of days 31 to 90 — privacy review #1): equal to its
 * 30-day line or 3 or more over it; with the 30-day line hidden (0 to 2),
 * only from 5.
 */
export function guardLongerPeriod(m90: MapSearchesOk, m30: MapSearches | undefined): MapSearchesOk {
  const thirty = m30 && m30.status === 'ok' ? m30 : null
  const keep = (v: number | null | undefined, ref: number | null | undefined): number | null => {
    if (typeof v !== 'number') return null
    if (typeof ref === 'number') return v - ref === 0 || v - ref >= 3 ? v : null
    return v >= 5 ? v : null
  }
  const u30 = thirty && thirty.used.status === 'ok' ? thirty.used : null
  const a30 = thirty && thirty.almostBy.status === 'ok' ? thirty.almostBy : null
  const used = m90.used.status !== 'ok' ? m90.used : {
    ...m90.used,
    price: {
      none: keep(m90.used.price.none, u30?.price.none), near: keep(m90.used.price.near, u30?.price.near),
      far: keep(m90.used.price.far, u30?.price.far), floor: keep(m90.used.price.floor, u30?.price.floor),
    },
    bedrooms: Object.fromEntries(Object.entries(m90.used.bedrooms).map(([k, v]) => [k, keep(v, u30?.bedrooms[k])])),
    types: { any: keep(m90.used.types.any, u30?.types.any), some: keep(m90.used.types.some, u30?.types.some) },
    publishedBy: keep(m90.used.publishedBy, u30?.publishedBy),
    rental: keep(m90.used.rental, u30?.rental),
  }
  const a = m90.almostBy
  const almostBy = a.status !== 'ok' ? a : {
    ...a,
    price: keep(a.price, a30?.price), priceMin: keep(a.priceMin, a30?.priceMin), type: keep(a.type, a30?.type),
    bedrooms: keep(a.bedrooms, a30?.bedrooms), rental: keep(a.rental, a30?.rental), publishedBy: keep(a.publishedBy, a30?.publishedBy),
    priceGaps: {
      g5: keep(a.priceGaps.g5, a30?.priceGaps.g5), g10: keep(a.priceGaps.g10, a30?.priceGaps.g10),
      g20: keep(a.priceGaps.g20, a30?.priceGaps.g20), gMore: keep(a.priceGaps.gMore, a30?.priceGaps.gMore),
    },
  }
  const lacks = m90.lacks
    .map((x) => ({ ...x, searches: keep(x.searches, thirty?.lacks.find((y) => y.min === x.min)?.searches) }))
    .filter((x): x is typeof x & { searches: number } => x.searches !== null)
  return { ...m90, used, almostBy, lacks }
}

/**
 * PUB-40 (board w-numbers): «Salieron 210 veces en búsquedas» / «Casas como la
 * tuya, en búsquedas del mapa este mes.» — PUB-38's `similar`: map searches
 * that showed a home of its district, side and type. Searches, not people; the
 * server sends it from 3. Anything else is «Necesitamos más datos», never a 0.
 */
export function similarSearches(
  m: MapSearches | undefined,
  propertyType: string | null | undefined,
  period: PeriodKey,
): { title: string; sub: string } | { moreData: string } {
  const plural = (propertyType && TYPE_PLURAL[propertyType]) || 'propiedades'
  const like = `${plural[0]!.toUpperCase()}${plural.slice(1)} como ${pronoun(propertyType) === 'lo' && propertyType ? 'el tuyo' : 'la tuya'}`
  const when = SIMILAR_WHEN[period]
  if (!m || m.status !== 'ok' || !m.similar || m.similar.status !== 'ok') {
    return { moreData: `Necesitamos más datos: aún hay pocas búsquedas del mapa de ${like.toLowerCase()} ${when}.` }
  }
  const n = m.similar.searches
  return { title: `Salieron ${fmt(n)} ${n === 1 ? 'vez' : 'veces'} en búsquedas`, sub: `${like}, en búsquedas del mapa ${when}.` }
}

const SIMILAR_WHEN: Record<PeriodKey, string> = { '7': 'esta semana', '30': 'este mes', '90': 'en estos días' }
