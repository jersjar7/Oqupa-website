// PE-04 (ADR-096): the national names index — every departamento, provincia
// and distrito of Peru by its ubigeo code, with the spelling Oqupa shows
// (accents) and the box around each district. public/boundaries/lugares.json
// (~127 KB, ~49 KB compressed), fetched once when a map search or a pin needs
// it. The search finds any district of Peru without loading any outline, and
// a pin's district is named by its code, never matched by name. Same file and
// rules as the app's lib/services/4_infrastructure/map/peru_places.dart.
//
// Made by the platform repo's scripts/boundaries/build-client-places.mjs from
// PE-02's files and the functions' district-names.js. Límites: Instituto
// Geográfico Nacional (IGN), Perú, vía OCHA HDX (CC BY-IGO 3.0).
import { findDistrict, normalizePlaceName, type PeruDistrict } from './peruGeography'

export const PLACES_URL = '/boundaries/lugares.json'
const PIURA = 'PE20'
const FILE_NAME = /^PE\d{2}-[a-z-]+\.geojson$/

/** west, south, east, north */
type Box = [number, number, number, number]

export interface PlacesJson {
  departamentos: Record<string, [string, string, number, number, number, number]>
  provincias: Record<string, string>
  distritos: Record<string, [string, number, number, number, number]>
}

/** One official district: its code, its three names and its box. */
export interface PeruPlace {
  code: string
  district: PeruDistrict
  box: { south: number; west: number; north: number; east: number }
}

const fold = (s: string) => normalizePlaceName(s).replace(/\s+/g, ' ')

export class PeruPlaces {
  private readonly folded = new Map<string, string>()

  private constructor(
    private readonly deps: Map<string, { name: string; file: string; box: Box }>,
    private readonly provs: Map<string, string>,
    private readonly dists: Map<string, { name: string; box: Box }>,
  ) {
    for (const [code, d] of dists) this.folded.set(code, fold(d.name))
  }

  static fromJson(j: PlacesJson): PeruPlaces {
    const deps = new Map<string, { name: string; file: string; box: Box }>()
    for (const [code, [name, file, w, s, e, n]] of Object.entries(j.departamentos ?? {})) {
      // Only a plain PE-02 file name ever becomes part of an address.
      if (FILE_NAME.test(file)) deps.set(code, { name, file, box: [w, s, e, n] })
    }
    const provs = new Map(Object.entries(j.provincias ?? {}))
    const dists = new Map<string, { name: string; box: Box }>()
    for (const [code, [name, w, s, e, n]] of Object.entries(j.distritos ?? {})) dists.set(code, { name, box: [w, s, e, n] })
    return new PeruPlaces(deps, provs, dists)
  }

  private static cached: Promise<PeruPlaces> | null = null

  /** The index, fetched and parsed once per page load. */
  static load(fetchImpl: typeof fetch = fetch): Promise<PeruPlaces> {
    PeruPlaces.cached ??= fetchImpl(PLACES_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`places ${r.status}`)
        return r.json() as Promise<PlacesJson>
      })
      .then((j) => {
        const p = PeruPlaces.fromJson(j)
        if (p.districtCount === 0) throw new Error('places: empty')
        return p
      })
      .catch((e) => {
        PeruPlaces.cached = null
        throw e
      })
    return PeruPlaces.cached
  }

  get departmentCount() { return this.deps.size }
  get provinceCount() { return this.provs.size }
  get districtCount() { return this.dists.size }
  get departmentCodes() { return [...this.deps.keys()] }

  departmentName(code: string): string | null { return this.deps.get(code)?.name ?? null }

  /** The departamento whose frame holds a point (the smallest one if frames overlap), or null. */
  departmentNameAt(lat: number, lng: number): string | null {
    let best: { name: string; area: number } | null = null
    for (const d of this.deps.values()) {
      const [w, so, e, n] = d.box
      if (lng < w || lng > e || lat < so || lat > n) continue
      const area = (e - w) * (n - so)
      if (!best || area < best.area) best = { name: d.name, area }
    }
    return best?.name ?? null
  }

  /** PE-06: a provincia's name ('PE0401' → «Arequipa»), or null. */
  provinceName(code: string): string | null { return this.provs.get(code) ?? null }

  /** PE-06: a district's name by its code, or null. */
  districtName(code: string): string | null { return this.dists.get(code)?.name ?? null }

  /** PE-06: a departamento's provincia codes, in code order. */
  provincesOf(dep: string): string[] {
    return [...this.provs.keys()].filter((c) => c.length === 6 && c.startsWith(dep)).sort()
  }

  /** PE-06: a provincia's district codes, in code order. */
  districtsOf(prov: string): string[] {
    return [...this.dists.keys()].filter((c) => c.length === 8 && c.startsWith(prov)).sort()
  }

  /** PE-06: every district code. */
  get districtCodes(): string[] { return [...this.dists.keys()] }

  /** PE-06: a district's box [west, south, east, north], or null. */
  boxOf(code: string): [number, number, number, number] | null { return this.dists.get(code)?.box ?? null }

  /** The PE-02 file holding a departamento's district outlines. */
  fileOf(departmentCode: string): string | null { return this.deps.get(departmentCode)?.file ?? null }

  /** The district a code stands for, or null. A Piura district is the site's
   *  own PIURA_DISTRICTS object. */
  place(code: string): PeruPlace | null {
    const d = this.dists.get(code)
    if (!d || code.length !== 8) return null
    const provincia = this.provs.get(code.slice(0, 6))
    const departamento = this.deps.get(code.slice(0, 4))?.name
    if (!provincia || !departamento) return null
    const district = (code.startsWith(PIURA) ? findDistrict(d.name, provincia) : null) ?? { distrito: d.name, provincia, departamento }
    const [west, south, east, north] = d.box
    return { code, district, box: { south, west, north, east } }
  }

  /** The departamentos a point may be in (a district box holds it), the one
   *  with most such districts first. Empty abroad and at sea. */
  departmentsAround(lat: number, lng: number): string[] {
    const hits = new Map<string, number>()
    for (const [code, { box: [w, s, e, n] }] of this.dists) {
      if (lng >= w && lng <= e && lat >= s && lat <= n) {
        const dep = code.slice(0, 4)
        hits.set(dep, (hits.get(dep) ?? 0) + 1)
      }
    }
    return [...hits.keys()].sort((a, b) => hits.get(b)! - hits.get(a)! || a.localeCompare(b))
  }

  /** Districts whose name has a word starting with the text (accents and
   *  capitals ignored; two letters at least). Piura's first (concept B3). */
  search(query: string, limit = 8): PeruPlace[] {
    const q = fold(query.trim())
    if (q.length < 2) return []
    const codes: string[] = []
    for (const [code, name] of this.folded) if (startsAWord(name, q)) codes.push(code)
    codes.sort((a, b) => {
      const pa = a.startsWith(PIURA) ? 0 : 1
      const pb = b.startsWith(PIURA) ? 0 : 1
      if (pa !== pb) return pa - pb
      const an = this.dists.get(a)!.name, bn = this.dists.get(b)!.name
      return an < bn ? -1 : an > bn ? 1 : a.localeCompare(b)
    })
    return codes.slice(0, limit).map((c) => this.place(c)).filter((p): p is PeruPlace => p != null)
  }

  /** The code of written names, or null when not certain: the name read
   *  inside its departamento (none written = Piura, as every listing was
   *  before PE-01); the provincia settles two of one name. */
  codeOf(distrito: string, provincia: string, departamento: string): string | null {
    // Answers already found: Explorar's search asks for every listing on
    // every search (hostile review r1 #8).
    const key = `${distrito}\u0000${provincia}\u0000${departamento}`
    if (this.codes.has(key)) return this.codes.get(key)!
    const code = this.findCode(distrito, provincia, departamento)
    this.codes.set(key, code)
    return code
  }

  private readonly codes = new Map<string, string | null>()

  private findCode(distrito: string, provincia: string, departamento: string): string | null {
    const name = fold(distrito ?? '')
    if (!name) return null
    const depName = fold(departamento ?? '')
    const dep = depName ? [...this.deps].find(([, d]) => fold(d.name) === depName)?.[0] : PIURA
    if (!dep) return null
    const codes = [...this.folded].filter(([c, n]) => c.startsWith(dep) && n === name).map(([c]) => c)
    if (codes.length === 1) return codes[0]!
    const prov = fold(provincia ?? '')
    if (codes.length === 0 || !prov) return null
    const inProv = codes.filter((c) => fold(this.provs.get(c.slice(0, 6)) ?? '') === prov)
    return inProv.length === 1 ? inProv[0]! : null
  }
}

function startsAWord(text: string, q: string): boolean {
  for (let i = 0; i + q.length <= text.length; i++) {
    if ((i === 0 || !/[a-z0-9]/.test(text[i - 1]!)) && text.startsWith(q, i)) return true
  }
  return false
}
