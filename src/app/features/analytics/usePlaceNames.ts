// PE-08 — the names of places anywhere in Peru for Analítica, from the national
// index (PE-04's lugares.json), loaded only with `peruWide` on. Piura keeps the
// site's own list, so Piura's screens never wait for it.
import { useEffect, useMemo, useState } from 'react'
import { PeruPlaces } from '@/lib/map/peruPlaces'
import { placeNamesFrom, type PlaceNames } from './pe08Rows'

const PIURA = 'PE20'
const URL_BASE = '/boundaries/peru/'
export const DISTRICT_OUTLINES_PIURA = '/boundaries/distritos_piura.geojson'

export function usePlaceNames(enabled: boolean): { names: PlaceNames; index: PeruPlaces | null } {
  const [index, setIndex] = useState<PeruPlaces | null>(null)
  useEffect(() => {
    if (!enabled) return undefined
    let off = false
    PeruPlaces.load().then((i) => { if (!off) setIndex(i) }).catch(() => { /* names fall back to Piura's list; places we cannot name stay out */ })
    return () => { off = true }
  }, [enabled])
  const names = useMemo(() => placeNamesFrom(index), [index])
  return { names, index }
}

/** The outlines of a departamento's districts: Piura's file as before, the others from PE-02's files. Null while the index loads. */
export function outlinesUrlFor(department: string, index: PeruPlaces | null): string | null {
  if (department === PIURA) return DISTRICT_OUTLINES_PIURA
  const file = index?.fileOf(department)
  return file ? `${URL_BASE}${file}` : null
}
export const PERU_OUTLINES_URL = `${URL_BASE}departamentos.geojson`
