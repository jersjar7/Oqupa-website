// DISC-02: the search on Explorar finds places only — districts and Mapbox
// places in the departamento de Piura — until DISC-31 adds inmobiliarias and
// asesores. Never sends where the person is (no proximity). PE-04 (switch
// `peruWide` on): the districts of all of Peru from the national names index
// (Mapbox places stay inside Piura). PE-04b: with the switch on, the Mapbox
// zones come from all of Peru too, the ones near the map view first — the view
// is sent rounded to 0.1° (~11 km), never an exact point.
import { PIURA_DISTRICTS, type PeruDistrict } from '@/lib/map/piuraDistricts'
import { normalizePlaceName } from '@/lib/map/peruGeography'
import { searchAddresses } from '@/lib/map/addressSearch'
import type { SearchResult } from '@/app/components/ui/SearchBox'
import type { PeruPlaces } from '@/lib/map/peruPlaces'
import { cleanPlaceName } from '@/lib/map/peruFence'

/** PE-04b: Mapbox's «Lima, Provincia de Lima, Perú» as the district rows say it: «Lima, Lima». */
const mapboxWhere = (place: string) =>
  place.replace(/,?\s*Perú$/, '').split(',').map((part) => cleanPlaceName(part)).filter(Boolean).join(', ')

export const PLACE_SEARCH_PLACEHOLDER = 'Busca un distrito o una zona'

/** Zones only: no streets, no numbered addresses (design review 2026-12-15). */
export const PLACE_TYPES = ['neighborhood', 'locality', 'place', 'district'] as const

export type PlaceHit =
  /** `box` (PE-04): the district's box from the national names index. */
  | { kind: 'district'; district: PeruDistrict; box?: { south: number; west: number; north: number; east: number } }
  | { kind: 'point'; lat: number; lng: number }

/** Districts whose name has a word starting with the text ("cas" → Castilla). */
export function matchingDistricts(query: string, limit = 4): PeruDistrict[] {
  const q = normalizePlaceName(query)
  if (q.length < 2) return []
  const starts = (d: PeruDistrict) => normalizePlaceName(d.distrito).split(/\s+/).some((w) => w.startsWith(q)) || normalizePlaceName(d.distrito).startsWith(q)
  return PIURA_DISTRICTS.filter(starts).slice(0, limit)
}

export const districtSubtitle = (d: PeruDistrict) => `Distrito · ${d.provincia === d.distrito ? `provincia de ${d.provincia}` : d.provincia}`

/** PE-04 (concept A7): a zone where nobody has published yet, said as it is. */
export const NO_LISTINGS_YET = 'Aún no hay propiedades'

/** «Distrito · Arequipa, Arequipa · 3 propiedades» (concept A7, B3). */
export function nationalDistrictSubtitle(d: PeruDistrict, count?: number): string {
  const where = `Distrito · ${d.provincia}, ${d.departamento}`
  if (count == null) return where
  return `${where} · ${count > 0 ? `${count} ${count === 1 ? 'propiedad' : 'propiedades'}` : NO_LISTINGS_YET}`
}

/** The map view's centre to 0.1° (~11 km): enough to put nearby zones first,
 *  never where someone is exactly (PE-04b). */
export function roughNear(near: { lat: number; lng: number }): { lat: number; lng: number } {
  const r = (v: number) => Math.round(v * 10) / 10
  return { lat: r(near.lat), lng: r(near.lng) }
}

/** One search: districts first, then up to 4 places from Mapbox. PE-04: with
 *  `national` (the `peruWide` switch on), the districts of all of Peru, Piura
 *  first; `countOf` gives how many listings a district code holds. PE-04b:
 *  with `national`, the Mapbox zones of all of Peru, nearest `near` (the map
 *  view) first; without it, `near` is ignored (Piura only, no proximity). */
export async function searchPlaces(
  query: string,
  { token, fetchFn, national, countOf, near }: { token: string; fetchFn?: typeof fetch; national?: PeruPlaces; countOf?: (code: string) => number; near?: { lat: number; lng: number } },
): Promise<{ results: SearchResult[]; hits: Map<string, PlaceHit> }> {
  const hits = new Map<string, PlaceHit>()
  const results: SearchResult[] = []
  if (national) {
    for (const p of national.search(query, 5)) {
      const id = `d:${p.code}`
      hits.set(id, { kind: 'district', district: p.district, box: p.box })
      results.push({ id, kind: 'zone', title: p.district.distrito, subtitle: nationalDistrictSubtitle(p.district, countOf?.(p.code)) })
    }
  } else {
    for (const d of matchingDistricts(query)) {
      const id = `d:${d.provincia}:${d.distrito}`
      hits.set(id, { kind: 'district', district: d })
      results.push({ id, kind: 'zone', title: d.distrito, subtitle: districtSubtitle(d) })
    }
  }
  let places: Awaited<ReturnType<typeof searchAddresses>> = []
  try {
    places = (await searchAddresses(query, {
      token,
      types: PLACE_TYPES,
      ...(national ? { peru: true, ...(near ? { near: roughNear(near) } : {}) } : {}),
      ...(fetchFn ? { fetchFn } : {}),
    })).filter((p) => !p.isStreet)
  } catch (e) {
    if (results.length === 0) throw e
  }
  const seen = new Set(results.map((r) => normalizePlaceName(r.title)))
  for (const p of places) {
    if (results.length >= 8) break
    if (seen.has(normalizePlaceName(p.name))) continue
    seen.add(normalizePlaceName(p.name))
    const id = `p:${p.id}`
    hits.set(id, { kind: 'point', lat: p.latitude, lng: p.longitude })
    results.push({ id, kind: 'zone', title: p.name, subtitle: national ? mapboxWhere(p.place) : p.place.replace(/,?\s*Perú$/, '') })
  }
  return { results, hits }
}
