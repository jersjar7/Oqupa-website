// PE-06 (ADR-096, concept batch K: F4, F92–F94, B5, F53/F54, D22/D23) — the
// words and rules of the district pickers for all of Peru, over the national
// names index (PE-04's PeruPlaces, /boundaries/lugares.json). Perú ›
// departamento › provincia › distrito; every district kept by its official
// code and shown with its provincia and departamento, so the two Salitral of
// Piura and the four Miraflores are never confused. The limit of 65 stays,
// across departamentos (the server's DISTRICTS_MAX). The app's twin is
// lib/ui/1_state/features/districts/national_district_choice.dart.
import { useEffect, useState } from 'react'
import { normalizePlaceName } from './peruGeography'
import { PeruPlaces } from './peruPlaces'
import { isPeruDistrictCode } from './peruDistrictCodes'

export const MAX_DISTRICTS = 65
export const TOO_MANY = 'Elige hasta 65 distritos.'
const PERU = 'Perú'
const HOME_PROVINCE = 'PE2001'
// Piura's city first in its province, as the Piura list always showed it.
const CITY = ['PE200101', 'PE200104', 'PE200115']

const fold = (s: string) => normalizePlaceName(s).replace(/\s+/g, ' ')
const byName = (a: string, b: string) => (fold(a) < fold(b) ? -1 : fold(a) > fold(b) ? 1 : 0)
const elegidos = (n: number) => `${n} ${n === 1 ? 'elegido' : 'elegidos'}`

export interface FieldLines { names: string; region: string }

export class NationalDistrictChoice {
  constructor(readonly places: PeruPlaces) {}

  isCode(code: string): boolean { return isPeruDistrictCode(code) && this.places.districtName(code) != null }

  /** Official codes only, each once, in the order given. */
  clean(codes: readonly string[]): string[] {
    const out: string[] = []
    for (const c of codes) if (this.isCode(c) && !out.includes(c)) out.push(c)
    return out
  }

  startProvince(chosen: readonly string[]): string {
    const first = chosen.find((c) => this.isCode(c))
    return first ? first.slice(0, 6) : HOME_PROVINCE
  }

  /** null = Perú; else a departamento (4) or provincia (6) code. */
  crumbs(level: string | null): string[] {
    if (level == null) return [PERU]
    const dep = this.departmentName(level.slice(0, 4))
    return level.length === 4 ? [PERU, dep] : [PERU, dep, this.provinceName(level)]
  }

  departments(): string[] {
    return [...this.places.departmentCodes].sort((a, b) => byName(this.departmentName(a), this.departmentName(b)))
  }

  departmentName(code: string): string { return this.places.departmentName(code) ?? '' }
  provinceName(code: string): string { return this.places.provinceName(code) ?? '' }
  name(code: string): string { return this.places.districtName(code) ?? '' }

  departmentsChosen(chosen: readonly string[]): string[] {
    const out: string[] = []
    for (const c of this.clean(chosen)) if (!out.includes(c.slice(0, 4))) out.push(c.slice(0, 4))
    return out
  }

  /** «2 elegidos: Piura, Castilla». */
  chosenIn(dep: string, chosen: readonly string[]): string {
    const names = this.clean(chosen).filter((c) => c.startsWith(dep)).map((c) => this.shortName(c))
    return `${elegidos(names.length)}: ${names.join(', ')}`
  }

  /** The capital provincia (…01) first, then by name. */
  provinces(dep: string): string[] {
    return this.places.provincesOf(dep).sort((a, b) => {
      const ca = a.endsWith('01') ? 0 : 1; const cb = b.endsWith('01') ? 0 : 1
      return ca - cb || byName(this.provinceName(a), this.provinceName(b))
    })
  }

  /** Piura's city first; then by name. */
  districts(prov: string): string[] {
    const rank = (c: string) => { const i = CITY.indexOf(c); return i >= 0 ? i : 10 }
    return this.places.districtsOf(prov).sort((a, b) => rank(a) - rank(b) || byName(this.name(a), this.name(b)))
  }

  /** «Provincia de Arequipa · 2 elegidos». */
  provinceHeader(prov: string, chosen: readonly string[]): string {
    const n = chosen.filter((c) => c.startsWith(prov)).length
    const base = `Provincia de ${this.provinceName(prov)}`
    return n === 0 ? base : `${base} · ${elegidos(n)}`
  }

  /** The name; with its provincia when its departamento has another district of that name. */
  shortName(code: string): string {
    const n = this.name(code)
    if (!n) return ''
    const dep = code.slice(0, 4)
    const twin = this.places.provincesOf(dep).some((p) => this.places.districtsOf(p).some((c) => c !== code && fold(this.name(c)) === fold(n)))
    return twin ? `${n} (${this.provinceName(code.slice(0, 6))})` : n
  }

  /** «Piura, Piura»: provincia and departamento. */
  line(code: string): string { return `${this.provinceName(code.slice(0, 6))}, ${this.departmentName(code.slice(0, 4))}` }

  /** For the team (as the server's email): «Cayma (Arequipa)», «Salitral (Sullana, Piura)». */
  teamLabel(code: string): string {
    const short = this.shortName(code)
    const dep = this.departmentName(code.slice(0, 4))
    return short.endsWith(')') ? `${short.slice(0, -1)}, ${dep})` : `${short} (${dep})`
  }

  names(codes: readonly string[]): string[] { return this.clean(codes).map((c) => this.shortName(c)) }

  fieldLines(codes: readonly string[]): FieldLines | null {
    const known = this.clean(codes)
    if (known.length === 0) return null
    const provinces = new Set(known.map((c) => c.slice(0, 6)))
    const deps = this.departmentsChosen(known)
    const region = provinces.size === 1 ? this.line(known[0]!)
      : deps.length === 1 ? this.departmentName(deps[0]!)
      : deps.map((d) => this.departmentName(d)).join(' · ')
    return { names: this.names(known).join(', '), region }
  }

  /** Above LISTO when more than one departamento: each one's names; with many, the counts. */
  acrossLine(chosen: readonly string[]): string | null {
    const known = this.clean(chosen)
    const deps = this.departmentsChosen(known)
    if (deps.length < 2) return null
    if (known.length > 6) return `${known.length} distritos en ${deps.length} departamentos`
    const and = (l: string[]) => (l.length === 1 ? l[0]! : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`)
    return `Elegidos: ${deps.map((d) => `${and(known.filter((c) => c.startsWith(d)).map((c) => this.shortName(c)))} (${this.departmentName(d)})`).join(' · ')}`
  }

  /** Districts whose name is exactly what was typed come first (F93), then the longer names; each group keeps the places' order. */
  search(query: string): string[] {
    const found = this.places.search(query, 40).map((p) => p.code)
    const q = fold(query.trim())
    const exact = (c: string) => (fold(this.name(c)) === q ? 0 : 1)
    return found.map((c, i) => [c, i] as const).sort((a, b) => exact(a[0]) - exact(b[0]) || a[1] - b[1]).map((x) => x[0])
  }

  /** The districts nearest a point, closest first (0 inside a district's box, then its middle). */
  nearest(lat: number, lng: number, limit = 20): string[] {
    const scored: [string, number, number][] = []
    for (const c of this.places.districtCodes) {
      const b = this.places.boxOf(c)
      if (!b) continue
      const [w, s, e, n] = b
      const dx = lng < w ? w - lng : lng > e ? lng - e : 0
      const dy = lat < s ? s - lat : lat > n ? lat - n : 0
      const mx = (w + e) / 2 - lng; const my = (s + n) / 2 - lat
      scored.push([c, dx * dx + dy * dy, mx * mx + my * my])
    }
    scored.sort((a, b) => a[1] - b[1] || a[2] - b[2])
    return scored.slice(0, limit).map((x) => x[0])
  }

  /** The choice with code added or removed; null when adding would pass 65. */
  toggle(chosen: readonly string[], code: string): string[] | null {
    if (chosen.includes(code)) return chosen.filter((c) => c !== code)
    if (chosen.length >= MAX_DISTRICTS) return null
    return [...chosen, code]
  }
}

// --- Urbanizaciones (the app's piura_urbanizaciones.dart, same list) ---------

const URB_PIURA = 'PE200101'; const URB_CASTILLA = 'PE200104'; const URB_SULLANA = 'PE200601'
/** Urbanizaciones of Piura's city that published listings name most, each in
 *  the district their pins fall in (production, 2026-12-18). Only a way to
 *  find a district — never stored. Keep the same as the app's list. */
export const URBANIZACIONES: readonly (readonly [string, string])[] = [
  ['El Chipe', URB_PIURA], ['Los Cocos del Chipe', URB_PIURA], ['Club Grau', URB_PIURA], ['Santa Isabel', URB_PIURA],
  ['San Eduardo', URB_PIURA], ['Santa María del Pinar', URB_PIURA], ['Pachitea', URB_PIURA],
  ['Miraflores', URB_CASTILLA], ['Miraflores Country Club', URB_CASTILLA], ['Boulevard Park Plaza', URB_CASTILLA],
  ['Talarita', URB_CASTILLA], ['La Primavera', URB_CASTILLA], ['Alameda Country Club', URB_CASTILLA],
  ['Las Colinas del Chira', URB_SULLANA],
]
const LEAD = new Set(['urb', 'urbanizacion'])

/** Districts whose urbanizaciones match at the start of a word, one per
 *  district with its shortest matching name («chipe» → El Chipe). */
export function searchUrbanizaciones(query: string): { district: string; urbanizacion: string }[] {
  const words = fold(query).replace(/\./g, ' ').split(/\s+/).filter(Boolean)
  while (words.length && LEAD.has(words[0]!)) words.shift()
  if (words.length === 0) return []
  const q = words.join(' ')
  const hit = (name: string) => {
    const parts = fold(name).split(' ')
    return parts.some((_, i) => parts.slice(i).join(' ').startsWith(q))
  }
  const best = new Map<string, string>()
  for (const [name, district] of URBANIZACIONES) {
    if (!hit(name)) continue
    const prev = best.get(district)
    if (prev == null || name.length < prev.length) best.set(district, name)
  }
  return [...best].map(([district, urbanizacion]) => ({ district, urbanizacion }))
}

// --- Loading once -------------------------------------------------------------

let loaded: NationalDistrictChoice | null = null

/** How the index is read (tests replace it). */
export const PeruPlacesLoader = { load: (): Promise<PeruPlaces> => PeruPlaces.load() }

export function loadNationalDistricts(): Promise<NationalDistrictChoice> {
  if (loaded) return Promise.resolve(loaded)
  return PeruPlacesLoader.load().then((p) => (loaded = new NationalDistrictChoice(p)))
}

/** The national names with the failure kept: `failed` when the index could
 *  not be read (no signal); `retry` reads it again. */
export function useNationalDistrictsState(enabled = true): { names: NationalDistrictChoice | null; failed: boolean; retry: () => void } {
  const [n, setN] = useState<NationalDistrictChoice | null>(enabled ? loaded : null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled || n) return
    let live = true
    loadNationalDistricts().then((x) => { if (live) { setN(x); setFailed(false) } }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [enabled, n, attempt])
  return { names: enabled ? n : null, failed: enabled && !n && failed, retry: () => { setFailed(false); setAttempt((a) => a + 1) } }
}

/** Tests: the names to use. */
export function _setNationalDistrictsForTests(n: NationalDistrictChoice | null): void { loaded = n }

/** The national names once loaded (null before, or when `enabled` is false). */
export function useNationalDistricts(enabled = true): NationalDistrictChoice | null {
  return useNationalDistrictsState(enabled).names
}

/** Undrawn (missing-designs.md): the list could not be read. */
export const LOAD_FAILED = 'No pudimos abrir la lista de distritos. Inténtalo de nuevo.'
