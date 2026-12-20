// NEG-06 — Analítica General and Mapa: the rows the district, region and heat
// maps show. Only sums over what the server sent (ADR-058). A place has its own
// row only when the server named it — 3 people or more (AN-00) — and nothing
// here splits finer than that: provinces are sums of the district rows shown.

import { districtCodeOf, districtNameOf } from '@/lib/districtCodes'
import type { Block, Looked, Places, Series } from './types'
import { daysBetween } from './selectors'
import { previousFrom } from './numbers'
import type { NationalParts } from './pe08Rows'

export interface PlaceRow {
  key: string
  label: string
  value: number
  /** Share of the opens with a place, whole percent. */
  pct: number
  /** Region: which districts make it up. */
  detail?: string
}

export type DistrictRows =
  | { kind: 'none' }
  | {
      kind: 'rows'
      /** Named places, most opens first. */
      rows: PlaceRow[]
      /** True when at least one place has its own row. */
      named: boolean
      other: number
      none: number
      located: number
      /** Every row together: Las abrieron. */
      total: number
      /** District code → opens, for the map. */
      shaded: Record<string, number>
      /** PE-08: the rest of Peru and outside Peru, when the rows come in three parts. */
      national?: NationalParts
    }

const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)

/** Las abrieron desde: districts, places outside Piura, Otros distritos, Sin ubicación. */
export function districtRows(places: Places | undefined): DistrictRows {
  const o = places && places.status !== 'not-recorded' ? places.opens : undefined
  // A record from before the rows existed counts people, not opens: never shown as opens.
  if (!o) return { kind: 'none' }
  const shaded: Record<string, number> = {}
  const named: Array<{ key: string; label: string; value: number }> = []
  for (const [code, v] of Object.entries(o.districts ?? {})) {
    const n = num(v)
    const name = districtNameOf(code)
    if (!name || !n) continue
    shaded[code] = n
    named.push({ key: code, label: name, value: n })
  }
  for (const [place, v] of Object.entries(o.away ?? {})) {
    const n = num(v)
    if (n) named.push({ key: `away:${place}`, label: place, value: n })
  }
  const other = num(o.other)
  const none = num(o.none)
  const located = named.reduce((s, r) => s + r.value, 0) + other
  named.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  return {
    kind: 'rows',
    rows: named.map((r) => ({ ...r, pct: pct(r.value, located) })),
    named: named.length > 0,
    other, none, located, total: located + none, shaded,
  }
}

const PROVINCES: Record<string, string> = {
  PE2001: 'Piura', PE2002: 'Ayabaca', PE2003: 'Huancabamba', PE2004: 'Morropón',
  PE2005: 'Paita', PE2006: 'Sullana', PE2007: 'Talara', PE2008: 'Sechura',
}

/** The province of a district, from its code (ubigeo: department, province, district). */
export function provinceOf(code: string): { code: string; name: string } | null {
  const p = code.slice(0, 6)
  const name = PROVINCES[p]
  return name && code.length === 8 ? { code: p, name } : null
}

/** "Piura y Castilla", "Piura, Castilla y Catacaos". */
const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

/** Mapa · región: the district rows summed by province. Places outside Piura and the merged rows stay as they are. */
export function provinceRows(d: Extract<DistrictRows, { kind: 'rows' }>): Extract<DistrictRows, { kind: 'rows' }> {
  const by = new Map<string, { name: string; value: number; parts: string[] }>()
  const away: PlaceRow[] = []
  for (const r of d.rows) {
    const p = d.shaded[r.key] !== undefined ? provinceOf(r.key) : null
    if (!p) { away.push(r); continue }
    const hit = by.get(p.code) ?? { name: p.name, value: 0, parts: [] }
    hit.value += r.value
    hit.parts.push(r.label)
    by.set(p.code, hit)
  }
  const shaded: Record<string, number> = {}
  const rows: PlaceRow[] = [...by.entries()].map(([code, p]) => {
    shaded[code] = p.value
    return { key: code, label: `Provincia de ${p.name}`, value: p.value, pct: pct(p.value, d.located), detail: andList(p.parts) }
  })
  rows.push(...away)
  rows.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  return { ...d, rows, shaded }
}

export type LookedRows =
  | { kind: 'thin'; looked: Looked }
  | { kind: 'rows'; n: number; rows: PlaceRow[]; shaded: Record<string, number> }

/** Mapa · calor: the districts most looked at on the map. */
export function lookedRows(looked: Looked | undefined): LookedRows {
  const l: Looked = looked ?? { status: 'not-recorded' }
  if (l.status !== 'ok') return { kind: 'thin', looked: l }
  const shaded: Record<string, number> = {}
  const all: PlaceRow[] = []
  for (const [code, v] of Object.entries(l.districts ?? {})) {
    const n = num(v)
    const name = districtNameOf(code)
    if (!name || !n) continue
    shaded[code] = n
    all.push({ key: code, label: name, value: n, pct: pct(n, l.n) })
  }
  all.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  return { kind: 'rows', n: l.n, rows: all.slice(0, 5), shaded }
}

/** How many of the owner's listings are in a district. */
export function homesIn(listings: Array<{ district: string | null }>, code: string): number {
  return listings.filter((l) => districtCodeOf(l.district) === code).length
}

/** 0–4: five shades relative to the largest value; any value above 0 gets at least the lightest. */
export function rampIndex(value: number, max: number): number {
  if (value <= 0 || max <= 0) return -1
  return Math.min(4, Math.max(0, Math.ceil((value / max) * 5) - 1))
}

/** A Mapbox fill colour: the shade of each district (or province) shown, the empty colour elsewhere. */
export function fillExpression(
  shaded: Record<string, number>, ramp: string[], empty: string, level: 'district' | 'province' | 'department',
): unknown {
  const entries = Object.entries(shaded).filter(([, v]) => v > 0)
  if (!entries.length) return empty
  const max = Math.max(...entries.map(([, v]) => v))
  const key = level === 'province' ? ['slice', ['get', 'ubigeo'], 0, 6] : ['get', 'ubigeo']
  const pairs = entries.flatMap(([k, v]) => [k, ramp[Math.round((rampIndex(v, max) / 4) * (ramp.length - 1))] ?? empty])
  return ['match', key, ...pairs, empty]
}

export interface ComparePoint {
  day: string
  seen: number
  /** The same day of the period before, or null when there is none to compare with. */
  before: number | null
}

/**
 * Las abrieron, por día, beside the days before: day k of the period against
 * day k of the period before — only when the server compares the periods too
 * (block.previous) and the series holds every day before.
 */
export function trendCompare(series: Series | undefined, block: Pick<Block, 'from' | 'to' | 'previous'>): { points: ComparePoint[]; compare: boolean } {
  if (!series?.start || !Array.isArray(series.seen)) return { points: [], compare: false }
  const prevFrom = previousFrom(block)
  const compare = !!block.previous && prevFrom >= series.start
  const days = daysBetween(series.start, block.to)
  const index = (day: string) => days.indexOf(day)
  const offset = compare ? index(block.from) - index(prevFrom) : 0
  const points: ComparePoint[] = []
  days.forEach((day, k) => {
    if (day < block.from || k >= series.seen.length) return
    const b = compare ? series.seen[k - offset] : undefined
    points.push({ day, seen: series.seen[k] ?? 0, before: compare ? (b ?? 0) : null })
  })
  return { points, compare }
}
