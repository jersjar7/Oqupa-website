// The departamento de Piura's outer border, for the location picker: a pin
// outside it is refused. Same file the map draws (BOUNDARY_LAYERS). Replaces
// the Google geometry check the picker used before Mapbox (map plan step 4).
//
// PE-01 (ADR-096): with the `peruWide` switch on, the border is Peru's
// (PE-02's public/boundaries/peru/peru.geojson) — DepartamentoBorder.load
// takes which one (`publishBorder`).
import { BOUNDARY_LAYERS } from '@/lib/constants'

export const PERU_BORDER_URL = '/boundaries/peru/peru.geojson'

/** Switch off: a pin outside the departamento (snaps back). */
export const OUTSIDE_PIURA = 'Ese punto está fuera del departamento de Piura. Mueve el mapa hasta tu propiedad.'

type Ring = [number, number][]
interface Feature { geometry?: { type: string; coordinates: unknown } | null }

export class DepartamentoBorder {
  private constructor(private readonly polygons: Ring[][]) {}

  static fromGeoJson(geojson: { features?: Feature[] }): DepartamentoBorder {
    const polygons: Ring[][] = []
    for (const f of geojson.features ?? []) {
      const g = f.geometry
      if (g?.type === 'Polygon') polygons.push(g.coordinates as Ring[])
      else if (g?.type === 'MultiPolygon') polygons.push(...(g.coordinates as Ring[][]))
    }
    return new DepartamentoBorder(polygons)
  }

  private static cached = new Map<string, Promise<DepartamentoBorder>>()

  /** Piura's border; `url` another (PERU_BORDER_URL). Read once per page. */
  static load(fetchImpl: typeof fetch = fetch, url: string = BOUNDARY_LAYERS[0]!.url): Promise<DepartamentoBorder> {
    let p = DepartamentoBorder.cached.get(url)
    if (!p) {
      p = fetchImpl(url)
        .then((r) => r.json() as Promise<{ features?: Feature[] }>)
        .then((g) => DepartamentoBorder.fromGeoJson(g))
        .catch((e) => {
          DepartamentoBorder.cached.delete(url)
          throw e
        })
      DepartamentoBorder.cached.set(url, p)
    }
    return p
  }

  contains(lat: number, lng: number): boolean {
    return this.polygons.some(
      ([outer, ...holes]) => !!outer && inRing(outer, lat, lng) && !holes.some((h) => inRing(h, lat, lng)),
    )
  }
}

function inRing(ring: Ring, lat: number, lng: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i]!
    const [bx, by] = ring[j]!
    if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}

/** The publish fence: Peru's border with `peruWide` on, Piura's otherwise. */
export function publishBorder(peruWide: boolean, fetchImpl: typeof fetch = fetch): Promise<DepartamentoBorder> {
  return DepartamentoBorder.load(fetchImpl, peruWide ? PERU_BORDER_URL : BOUNDARY_LAYERS[0]!.url)
}
