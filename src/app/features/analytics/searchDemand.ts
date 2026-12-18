// NEG-38 — «Qué buscan» (board w-an-demand): the sums and words behind the
// view. Everything comes from PUB-38's nightly record (spec 04 §4.9): the
// page only adds days into weeks and turns the server's lines into words. A
// line the server hid (null, under 3 people) is left out, never shown as 0.
// No saved searches and no alerts (ADR-085).

import type { AlmostBy, MapSearchesOk, Marks, SearchSeries, UsedFilters } from './types'
import { daysBetween } from './selectors'
import { shortDay } from './words'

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
export function weeklySearches(s: SearchSeries | undefined, publishedDay: string | null | undefined): Week[] {
  if (!s || !Array.isArray(s.included) || s.included.length === 0) return []
  const counts = byDay(s)
  const last = shift(s.start, s.included.length - 1)
  const first = publishedDay && publishedDay > s.start ? publishedDay : s.start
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
  return { day: m.day, diff: sum(m.day, shift(m.day, 6)) - sum(shift(m.day, -7), shift(m.day, -1)) }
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
