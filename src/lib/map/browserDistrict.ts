// DISC-02 build rule (concept w-sys-location): the website works out the
// district in the browser, so a person's exact point never reaches Oqupa.
// The server already takes a district code or "outside Piura" instead of a
// point (functions lib/listing-counts.js cleanPlace / cleanSearch).
import { OFFICIAL_DISTRICT_LIST } from '@/lib/districtCodes'
import { normalizePlaceName, type PeruDistrict } from './peruGeography'
import { DistrictResolver } from './districtResolver'

/** Ubigeo province codes of the departamento de Piura. */
const PROVINCE_CODE: Record<string, string> = {
  piura: 'PE2001', ayabaca: 'PE2002', huancabamba: 'PE2003', morropon: 'PE2004',
  paita: 'PE2005', sullana: 'PE2006', talara: 'PE2007', sechura: 'PE2008',
}

/** The official code of a district ('Castilla', Piura → 'PE200104'); the
 *  provincia settles the one name used twice (Salitral). */
export function codeOfDistrict(d: Pick<PeruDistrict, 'distrito' | 'provincia'>): string | null {
  const name = normalizePlaceName(d.distrito)
  const matches = OFFICIAL_DISTRICT_LIST.filter(([n]) => normalizePlaceName(n) === name)
  if (matches.length === 1) return matches[0]![1]
  const prefix = PROVINCE_CODE[normalizePlaceName(d.provincia)]
  return matches.find(([, code]) => prefix && code.startsWith(prefix))?.[1] ?? null
}

export type BrowserPlace = { district: string } | { outside: true }

/** Where a point is, as Oqupa may know it: a district code, or outside Piura. */
export function placeOfPoint(resolver: Pick<DistrictResolver, 'districtAt'>, lat: number, lng: number): BrowserPlace {
  const d = resolver.districtAt(lat, lng)
  const code = d ? codeOfDistrict(d) : null
  return code ? { district: code } : { outside: true }
}

/** The districts under some points of the screen, without the points. */
export function districtsOfPoints(resolver: Pick<DistrictResolver, 'districtAt'>, points: Array<{ lat: number; lng: number }>): string[] {
  const out = new Set<string>()
  for (const p of points) {
    const d = resolver.districtAt(p.lat, p.lng)
    const code = d ? codeOfDistrict(d) : null
    if (code) out.add(code)
  }
  return [...out]
}

/** The bundled outlines (one fetch per page load, from oqupa.com itself). */
export const loadDistricts = (): Promise<DistrictResolver> => DistrictResolver.load()
