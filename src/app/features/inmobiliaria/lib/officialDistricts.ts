// NEG-11 — the districts an inmobiliaria works in ("Distritos donde
// trabajan"): the official 65 of the departamento de Piura (DIRECTION v3.6),
// stored as their codes ('PE200104'), the codes the server checks
// (functions/lib/district-of-point.js) and the Analítica maps use.
import { OFFICIAL_DISTRICT_LIST } from '@/lib/districtCodes'
import { provinceOf } from '@/app/features/analytics/mapRows'
import { useNationalDistricts } from '@/lib/map/nationalDistricts'

export interface OfficialDistrict { code: string; name: string; province: string }
export interface DistrictGroup { province: string; districts: OfficialDistrict[] }

// Where most listings are first; the rest after.
const PROVINCE_ORDER = ['Piura', 'Sullana', 'Paita', 'Talara', 'Sechura', 'Morropón', 'Ayabaca', 'Huancabamba']
// Piura's city is three districts: they come first in their province.
const CITY = ['PE200101', 'PE200104', 'PE200115']

export const OFFICIAL_DISTRICTS: readonly OfficialDistrict[] = Object.freeze(
  OFFICIAL_DISTRICT_LIST.map(([name, code]) => ({ code, name, province: provinceOf(code)?.name ?? '' })),
)

const BY_CODE = new Map(OFFICIAL_DISTRICTS.map((d) => [d.code, d]))

function rank(d: OfficialDistrict): number {
  const city = CITY.indexOf(d.code)
  if (city >= 0) return city
  return d.code.endsWith('01') ? -1 : 10
}

export const DISTRICT_GROUPS: readonly DistrictGroup[] = Object.freeze(
  PROVINCE_ORDER.map((province) => ({
    province,
    districts: OFFICIAL_DISTRICTS.filter((d) => d.province === province)
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'es')),
  })),
)

const fold = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().trim()

/** The search box: the start of any word of the district or its province, ignoring accents and capitals. */
export function matchDistricts(query: string): OfficialDistrict[] {
  const q = fold(query).replace(/\s+/g, ' ')
  if (!q) return []
  const hit = (text: string) => {
    const t = fold(text)
    return t.startsWith(q) || t.split(/[\s(]+/).some((w) => w.startsWith(q))
  }
  return DISTRICT_GROUPS.flatMap((g) => g.districts).filter((d) => hit(d.name) || hit(d.province))
}

/** The name as shown; the one name that two districts share says its province. */
export function districtLabel(code: string): string {
  const d = BY_CODE.get(code)
  if (!d) return ''
  return d.name === 'Salitral' ? `Salitral (${d.province})` : d.name
}

/** The names of the codes, in the order chosen; unknown codes left out. */
export function namesOf(codes: readonly string[]): string[] {
  return codes.map(districtLabel).filter(Boolean)
}

export const countLabel = (n: number) => `${n} ${n === 1 ? 'distrito' : 'distritos'}`

/**
 * PE-06: the names of codes from any departamento, and the place under them
 * («Castilla» over «Piura, Piura»; «Piura, Cayma» over «Piura · Arequipa»).
 * The national names load when `national` (the `peruWide` switch) is on or a
 * code is outside Piura's list; until then, Piura's names as before and no
 * place line.
 */
export function useDistrictNames(codes: readonly string[], national: boolean): { names: string[]; region: string | null } {
  const outside = codes.some((c) => !BY_CODE.has(c))
  const n = useNationalDistricts(national || outside)
  if (!n) return { names: namesOf(codes), region: null }
  const lines = n.fieldLines(codes)
  return { names: n.names(codes), region: national ? lines?.region ?? null : null }
}
