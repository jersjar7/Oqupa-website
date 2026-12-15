// DISC-02: the search on Explorar finds places only — districts and Mapbox
// places in the departamento de Piura — until DISC-31 adds inmobiliarias and
// asesores. Never sends where the person is (no proximity).
import { PIURA_DISTRICTS, type PeruDistrict } from '@/lib/map/piuraDistricts'
import { normalizePlaceName } from '@/lib/map/peruGeography'
import { searchAddresses } from '@/lib/map/addressSearch'
import type { SearchResult } from '@/app/components/ui/SearchBox'

export const PLACE_SEARCH_PLACEHOLDER = 'Busca un distrito o una zona'

/** Zones only: no streets, no numbered addresses (design review 2026-12-15). */
export const PLACE_TYPES = ['neighborhood', 'locality', 'place', 'district'] as const

export type PlaceHit =
  | { kind: 'district'; district: PeruDistrict }
  | { kind: 'point'; lat: number; lng: number }

/** Districts whose name has a word starting with the text ("cas" → Castilla). */
export function matchingDistricts(query: string, limit = 4): PeruDistrict[] {
  const q = normalizePlaceName(query)
  if (q.length < 2) return []
  const starts = (d: PeruDistrict) => normalizePlaceName(d.distrito).split(/\s+/).some((w) => w.startsWith(q)) || normalizePlaceName(d.distrito).startsWith(q)
  return PIURA_DISTRICTS.filter(starts).slice(0, limit)
}

export const districtSubtitle = (d: PeruDistrict) => `Distrito · ${d.provincia === d.distrito ? `provincia de ${d.provincia}` : d.provincia}`

/** One search: districts first, then up to 4 places from Mapbox. */
export async function searchPlaces(
  query: string,
  { token, fetchFn }: { token: string; fetchFn?: typeof fetch },
): Promise<{ results: SearchResult[]; hits: Map<string, PlaceHit> }> {
  const hits = new Map<string, PlaceHit>()
  const results: SearchResult[] = []
  for (const d of matchingDistricts(query)) {
    const id = `d:${d.provincia}:${d.distrito}`
    hits.set(id, { kind: 'district', district: d })
    results.push({ id, kind: 'zone', title: d.distrito, subtitle: districtSubtitle(d) })
  }
  let places: Awaited<ReturnType<typeof searchAddresses>> = []
  try {
    places = (await searchAddresses(query, { token, types: PLACE_TYPES, ...(fetchFn ? { fetchFn } : {}) })).filter((p) => !p.isStreet)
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
    results.push({ id, kind: 'zone', title: p.name, subtitle: p.place.replace(/,?\s*Perú$/, '') })
  }
  return { results, hits }
}
