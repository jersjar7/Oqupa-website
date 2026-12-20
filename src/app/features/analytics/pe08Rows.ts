// PE-08 (ADR-096) — Analítica for any departamento: «Desde dónde las abrieron»
// in three parts (the listings' departamento by district, the rest of Peru by
// departamento, outside Peru), the maps framed on the departamento, Calor and
// Mercado for one departamento. Only sums over what the server sent (ADR-058):
// a place has its own row only when the server named it — 3 people or more.
import { districtNameOf } from '@/lib/districtCodes'
import type { DistrictRows, PlaceRow } from './mapRows'
import { marketRows } from './propertyTab'
import type { Looked, Market, PlaceNational, Places } from './types'

export interface PlaceNames {
  district: (code: string) => string | null
  department: (code: string) => string | null
}

/** Piura's districts keep the site's own list; every other place is named from the national index. */
export function placeNamesFrom(index: { districtName: (c: string) => string | null; departmentName: (c: string) => string | null } | null): PlaceNames {
  return {
    district: (code) => districtNameOf(code) ?? index?.districtName(code) ?? null,
    department: (code) => index?.departmentName(code) ?? (code === 'PE20' ? 'Piura' : null),
  }
}

export interface NationalParts {
  frame: string
  frameName: string
  /** The rest of Peru, one row per departamento. */
  departments: PlaceRow[]
  otherDepartments: number
  abroad: number
  /** The old apps' «Fuera de Piura», and written cities: their true names. */
  away: PlaceRow[]
}

const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)
const byValue = (a: { value: number; label: string }, b: { value: number; label: string }) => b.value - a.value || a.label.localeCompare(b.label)

/** Las abrieron desde, in three parts. `none` kind when the record has no PE-08 rows. */
export function nationalRows(places: Places | undefined, names: PlaceNames, seen: number): DistrictRows {
  const n: PlaceNational | undefined = places && places.status !== 'not-recorded' ? places.national : undefined
  const o = n?.opens
  if (!n || !o) return { kind: 'none' }
  const frameName = names.department(n.frame) ?? 'el departamento'
  const shaded: Record<string, number> = {}
  const districts: Array<{ key: string; label: string; value: number }> = []
  for (const [code, v] of Object.entries(o.districts ?? {})) {
    const value = num(v)
    const label = names.district(code)
    if (!label || !value) continue
    shaded[code] = value
    districts.push({ key: code, label, value })
  }
  const departments: Array<{ key: string; label: string; value: number }> = []
  for (const [code, v] of Object.entries(o.departments ?? {})) {
    const value = num(v)
    const label = names.department(code)
    if (label && value) departments.push({ key: code, label, value })
  }
  const away: Array<{ key: string; label: string; value: number }> = []
  for (const [label, v] of Object.entries(o.away ?? {})) {
    const value = num(v)
    if (value) away.push({ key: `away:${label}`, label, value })
  }
  const other = num(o.otherDistricts)
  const otherDepartments = num(o.otherDepartments)
  const abroad = num(o.abroad)
  const located = districts.concat(departments, away).reduce((s, r) => s + r.value, 0) + other + otherDepartments + abroad
  const none = num(o.none)
  const total = located + none
  const add = (rows: Array<{ key: string; label: string; value: number }>): PlaceRow[] => rows.sort(byValue).map((r) => ({ ...r, pct: pct(r.value, located) }))
  const parts: NationalParts = {
    frame: n.frame, frameName, departments: add(departments), otherDepartments, abroad, away: add(away),
  }
  return {
    kind: 'rows',
    rows: add(districts),
    named: districts.length > 0,
    other, none, located, total: total || seen, shaded,
    national: parts,
  }
}

/** The «Perú» map: the framed departamento carries its districts' opens, the others their own line. */
export function peruShaded(r: Extract<DistrictRows, { kind: 'rows' }>): Record<string, number> {
  const p = r.national
  if (!p) return {}
  const out: Record<string, number> = {}
  const inFrame = r.rows.reduce((s, x) => s + x.value, 0) + r.other
  if (inFrame > 0) out[p.frame] = inFrame
  for (const d of p.departments) out[d.key] = d.value
  return out
}

/** Mapa · calor, framed on the departamento: only its districts. */
export function lookedRowsNational(looked: Looked | undefined, names: PlaceNames, frame: string):
  | { kind: 'thin'; looked: Looked }
  | { kind: 'rows'; n: number; rows: PlaceRow[]; shaded: Record<string, number> } {
  const l: Looked = looked ?? { status: 'not-recorded' }
  if (l.status !== 'ok') return { kind: 'thin', looked: l }
  const shaded: Record<string, number> = {}
  const all: PlaceRow[] = []
  for (const [code, v] of Object.entries(l.districts ?? {})) {
    if (!code.startsWith(frame)) continue
    const value = num(v)
    const label = names.district(code)
    if (!label || !value) continue
    shaded[code] = value
    all.push({ key: code, label, value, pct: pct(value, l.n) })
  }
  all.sort(byValue)
  return { kind: 'rows', n: l.n, rows: all.slice(0, 5), shaded }
}

/** Mercado for one departamento: its districts, or «thin» when none has a number on this side. */
export function departmentMarket(market: Market | undefined, department: string, side: 'venta' | 'alquiler'):
  | { kind: 'thin' }
  | { kind: 'rows'; rows: ReturnType<typeof marketRows>['rows']; shaded: Record<string, number> } {
  if (!market || market.status !== 'ok') return { kind: 'thin' }
  const districts = Object.fromEntries(Object.entries(market.districts ?? {}).filter(([code]) => code.startsWith(department)))
  const m = marketRows({ ...market, districts }, side)
  if (!m.rows.some((r) => r.homes !== null)) return { kind: 'thin' }
  return { kind: 'rows', rows: m.rows, shaded: m.shaded }
}
