// Which official district a point is in — map plan step 1 (ADR-031).
//
// Google's address lookup is NOT trusted for the district: measured 2026-10-24,
// it answers "Piura" (the city) for pins in Castilla and in Veintiséis de
// Octubre, and a village name ("Chato") elsewhere. The pin is checked against
// the official outlines instead — public/boundaries/distritos_piura.geojson,
// IGN Perú via OCHA HDX, CC BY-IGO (credited in Términos). The same file and the
// same rules as the app's DistrictResolver. PE-04: NationalDistrictResolver
// below answers anywhere in Peru (behind `peruWide`).
import { findDistrict, type PeruDistrict } from './peruGeography'
import { PeruPlaces, type PeruPlace } from './peruPlaces'

type Ring = [number, number][] // [lng, lat]
interface Outline { district: PeruDistrict; outer: Ring; holes: Ring[]; code: string | null }

interface GeoFeature {
  type?: string
  properties?: Record<string, unknown> | null
  geometry?: { type: string; coordinates: unknown } | null
}
export interface DistrictGeoJson { type?: string; features?: GeoFeature[] }

export const DISTRICT_OUTLINES_URL = '/boundaries/distritos_piura.geojson'

export class DistrictResolver {
  private constructor(
    private readonly outlines: Outline[],
    /** Outline names that matched no official district (empty for the real file). */
    readonly unmatchedOutlineNames: string[],
  ) {}

  static fromGeoJson(geojson: DistrictGeoJson): DistrictResolver {
    const outlines: Outline[] = []
    const unmatched: string[] = []
    for (const f of geojson.features ?? []) {
      const props = f.properties ?? {}
      const name = typeof props.distrito === 'string' ? props.distrito : undefined
      const prov = typeof props.provincia === 'string' ? props.provincia : undefined
      const district = findDistrict(name, prov)
      if (!district) {
        unmatched.push(name ?? '(sin nombre)')
        continue
      }
      const code = typeof props.ubigeo === 'string' ? props.ubigeo : null
      for (const poly of polygonsOf(f.geometry)) {
        outlines.push({ district, outer: poly[0]!, holes: poly.slice(1), code })
      }
    }
    return new DistrictResolver(outlines, unmatched)
  }

  private static cached: Promise<DistrictResolver> | null = null

  /** The bundled outlines, fetched and parsed once per page load. */
  static load(fetchImpl: typeof fetch = fetch): Promise<DistrictResolver> {
    DistrictResolver.cached ??= fetchImpl(DISTRICT_OUTLINES_URL)
      .then((r) => r.json() as Promise<DistrictGeoJson>)
      .then((g) => DistrictResolver.fromGeoJson(g))
      .catch((e) => {
        DistrictResolver.cached = null
        throw e
      })
    return DistrictResolver.cached
  }

  outlineCountFor(district: PeruDistrict): number {
    return this.outlines.filter((o) => o.district === district).length
  }

  /** The box around a district's outlines, for moving the map to it (DISC-02's
   *  search); null when the file has no outline for it. */
  boundsOf(district: PeruDistrict): { south: number; west: number; north: number; east: number } | null {
    let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity
    for (const o of this.outlines) {
      if (o.district.distrito !== district.distrito || o.district.provincia !== district.provincia) continue
      for (const [lng, lat] of o.outer) {
        if (lat < south) south = lat
        if (lat > north) north = lat
        if (lng < west) west = lng
        if (lng > east) east = lng
      }
    }
    return Number.isFinite(south) ? { south, west, north, east } : null
  }

  /** The official district whose outline contains the point, or null. */
  districtAt(lat: number, lng: number): PeruDistrict | null {
    for (const o of this.outlines) {
      if (inRing(o.outer, lat, lng) && !o.holes.some((h) => inRing(h, lat, lng))) return o.district
    }
    return null
  }

  /** PE-04: the official code of the district holding the point, or null. */
  districtCodeAt(lat: number, lng: number): string | null {
    for (const o of this.outlines) {
      if (inRing(o.outer, lat, lng) && !o.holes.some((h) => inRing(h, lat, lng))) return o.code
    }
    return null
  }

  /** The district to save for a pin: its outline; only outside every outline,
   *  Google's name if official; otherwise null and the owner chooses. */
  districtForPin(lat: number, lng: number, googleDistrito?: string | null, googleProvincia?: string | null): PeruDistrict | null {
    return this.districtAt(lat, lng) ?? findDistrict(googleDistrito, googleProvincia)
  }
}

function polygonsOf(geometry: GeoFeature['geometry']): Ring[][] {
  if (!geometry) return []
  if (geometry.type === 'Polygon') return [geometry.coordinates as Ring[]]
  if (geometry.type === 'MultiPolygon') return geometry.coordinates as Ring[][]
  return []
}

/** Ray casting (even-odd rule). Rings are [lng, lat] pairs. */
function inRing(ring: Ring, lat: number, lng: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i]!
    const [bx, by] = ring[j]!
    if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}

// --- PE-04 (ADR-096): the district of a pin anywhere in Peru ----------------------

/** The largest departamento file is Cusco's, 724 KB; anything bigger is not
 *  one of ours and is not read. */
export const MAX_DEPARTMENT_FILE_BYTES = 1_500_000
export const DEPARTMENT_FILES_URL = '/boundaries/peru/'
/** The whole download, however slowly it comes (hostile review r1 #2). */
export const DEPARTMENT_FILE_TIMEOUT_MS = 25_000

/** One PE-02 departamento file from oqupa.com itself; null on any failure,
 *  a status other than 200, or more than MAX_DEPARTMENT_FILE_BYTES. */
export async function fetchDepartmentFile(
  file: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DEPARTMENT_FILE_TIMEOUT_MS,
): Promise<string | null> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), timeoutMs)
  try {
    const res = await fetchImpl(`${DEPARTMENT_FILES_URL}${file}`, { signal: abort.signal })
    const declared = Number(res.headers.get('content-length'))
    if (res.status !== 200 || declared > MAX_DEPARTMENT_FILE_BYTES) {
      abort.abort() // the connection is not kept open (hostile review r2 #3)
      return null
    }
    if (!res.body) {
      const text = await res.text()
      return text.length > MAX_DEPARTMENT_FILE_BYTES ? null : text
    }
    // Read as it comes and stop at the cap, whatever the headers said.
    const reader = res.body.getReader()
    const parts: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_DEPARTMENT_FILE_BYTES) {
        abort.abort()
        return null
      }
      parts.push(value)
    }
    const all = new Uint8Array(size)
    let at = 0
    for (const p of parts) {
      all.set(p, at)
      at += p.byteLength
    }
    return new TextDecoder().decode(all)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** The answer for one pin: the official district and its code, or none.
 *  `unavailable`: a departamento file the pin may be in could not be read
 *  (no signal, or a broken answer) — unknown, never guessed. */
export interface PinDistrict { code: string | null; district: PeruDistrict | null; unavailable: boolean }
const NONE: PinDistrict = { code: null, district: null, unavailable: false }
const found = (p: PeruPlace): PinDistrict => ({ code: p.code, district: p.district, unavailable: false })

type CodedOutline = { code: string; outer: Ring; holes: Ring[] }

/** Parses one PE-02 departamento file; throws unless it is a GeoJSON
 *  FeatureCollection whose every district code belongs to `dep` — the site's
 *  fallback page or another departamento's file is never read as this one. */
export function departmentOutlines(text: string, dep: string): CodedOutline[] {
  const g = JSON.parse(text) as DistrictGeoJson
  if (!g || g.type !== 'FeatureCollection') throw new Error('not a FeatureCollection')
  const out: CodedOutline[] = []
  for (const f of g.features ?? []) {
    const code = f.properties?.ubigeo
    if (typeof code !== 'string' || code.length !== 8 || !code.startsWith(dep)) throw new Error(`district ${String(code)} is not in ${dep}`)
    for (const poly of polygonsOf(f.geometry)) out.push({ code, outer: poly[0]!, holes: poly.slice(1) })
  }
  if (out.length === 0) throw new Error('no districts')
  return out
}

/**
 * Which official district a pin is in, anywhere in Peru. Piura's outlines
 * (the file the site already serves) answer first — Piura exactly as before.
 * Elsewhere the national names index picks the departamento(s) whose district
 * boxes hold the pin, and only that departamento's PE-02 file is fetched,
 * checked and kept (at most `keepDepartments`). The outline's code names the
 * district from the index — never a name matched against Google's answer.
 * Same rules as the app's NationalDistrictResolver.
 */
export class NationalDistrictResolver {
  private readonly places: () => Promise<PeruPlaces>
  private readonly piura: () => Promise<DistrictResolver>
  private readonly fetchFile: (file: string) => Promise<string | null>
  private readonly keep: number
  private readonly held = new Map<string, CodedOutline[]>()
  private readonly loading = new Map<string, Promise<CodedOutline[] | null>>()

  constructor(o: {
    places: () => Promise<PeruPlaces>
    piura: () => Promise<DistrictResolver>
    fetchFile: (file: string) => Promise<string | null>
    keepDepartments?: number
  }) {
    this.places = o.places
    this.piura = o.piura
    this.fetchFile = o.fetchFile
    this.keep = o.keepDepartments ?? 3
  }

  private static instance: NationalDistrictResolver | null = null

  /** The site's one resolver. */
  static shared(): NationalDistrictResolver {
    return (NationalDistrictResolver.instance ??= new NationalDistrictResolver({
      places: () => PeruPlaces.load(),
      piura: () => DistrictResolver.load(),
      fetchFile: (f) => fetchDepartmentFile(f),
    }))
  }

  get heldDepartments(): string[] { return [...this.held.keys()] }

  async districtAt(lat: number, lng: number): Promise<PinDistrict> {
    const places = await this.places()
    let piuraChecked = false
    try {
      const code = (await this.piura()).districtCodeAt(lat, lng)
      const p = code ? places.place(code) : null
      if (p) return found(p)
      piuraChecked = true
    } catch {
      // Piura's file unreadable: Piura's departamento file below.
    }
    let unavailable = false
    for (const dep of places.departmentsAround(lat, lng)) {
      // Piura's own outlines already said no (a pin on its coast): its file
      // holds the same outlines, so it is never downloaded (hostile review r1 #4).
      if (piuraChecked && dep === 'PE20') continue
      const outlines = await this.outlinesOf(dep, places)
      if (!outlines) {
        unavailable = true
        continue
      }
      const o = outlines.find((x) => inRing(x.outer, lat, lng) && !x.holes.some((h) => inRing(h, lat, lng)))
      if (o) {
        const p = places.place(o.code)
        return p ? found(p) : NONE
      }
    }
    return unavailable ? { ...NONE, unavailable: true } : NONE
  }

  private async outlinesOf(dep: string, places: PeruPlaces): Promise<CodedOutline[] | null> {
    const held = this.held.get(dep)
    if (held) {
      this.held.delete(dep)
      this.held.set(dep, held) // most recently used
      return held
    }
    const file = places.fileOf(dep)
    if (!file) return null
    let p = this.loading.get(dep)
    if (!p) {
      p = this.download(dep, file)
      this.loading.set(dep, p)
    }
    const outlines = await p
    this.loading.delete(dep)
    if (!outlines) return null
    this.held.delete(dep)
    this.held.set(dep, outlines)
    while (this.held.size > this.keep) this.held.delete(this.held.keys().next().value!)
    return outlines
  }

  private async download(dep: string, file: string): Promise<CodedOutline[] | null> {
    const text = await this.fetchFile(file).catch(() => null)
    if (text == null || text.length > MAX_DEPARTMENT_FILE_BYTES) return null
    try {
      return departmentOutlines(text, dep)
    } catch {
      return null
    }
  }
}

