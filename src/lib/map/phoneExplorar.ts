// VAR-02 — Explorar at phone width (concept m-w-home, m-w-map-loading,
// m-w-list-ios, m-w-empty). One server switch, `phoneExplorar`, off until it is
// turned on; off, the phone map is exactly as DISC-02 built it.
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { Bounds } from '@/lib/map/mapPoint'
import type { MapFilters } from '@/types/explore'
import { EXPLORAR_SORTS, bedroomsChipLabel, publishedByChipLabel } from '@/lib/map/explorar'
import type { ListSort } from '@/lib/map/listLogic'

export const PHONE_EXPLORAR_SWITCH = 'phoneExplorar'

export const PHONE_EXPLORAR_WORDS = {
  loadingMap: 'Cargando el mapa…',
  emptyTitle: 'No hay propiedades con estos filtros aquí',
  emptyZone: 'No hay propiedades aquí',
  emptyZoneLine: 'Prueba en una zona más grande.',
  emptyNoFilters: 'Sin resultados aquí',
  clearFilters: 'Quitar filtros',
  widenArea: 'Ampliar la zona',
} as const

const short = (n: number): string => n.toLocaleString('en-US')

/** «Casa · 4+ hab. · hasta US$ 120,000»: what the filters ask for, in one line. */
export function emptyFiltersSummary(f: MapFilters): string {
  const parts: string[] = []
  if (f.propertyTypes.length) {
    const first = PROPERTY_TYPE_LABELS[f.propertyTypes[0] as keyof typeof PROPERTY_TYPE_LABELS] ?? f.propertyTypes[0]!
    parts.push(f.propertyTypes.length === 1 ? first : `${first} +${f.propertyTypes.length - 1}`)
  }
  if (f.bedroomsMin != null) parts.push(bedroomsChipLabel(f))
  const sym = f.priceCurrency === 'PEN' ? 'S/' : 'US$'
  if (f.priceMin != null && f.priceMax != null) parts.push(`${sym} ${short(f.priceMin)} – ${short(f.priceMax)}`)
  else if (f.priceMin != null) parts.push(`desde ${sym} ${short(f.priceMin)}`)
  else if (f.priceMax != null) parts.push(`hasta ${sym} ${short(f.priceMax)}`)
  if (f.publishedBy) parts.push(publishedByChipLabel(f))
  return parts.join(' · ')
}

/** The view grown by `factor` around its centre («Ampliar la zona»). */
export function expandBounds(b: Bounds, factor: number): Bounds {
  const lat = (b.south + b.north) / 2
  const lng = (b.west + b.east) / 2
  const halfLat = ((b.north - b.south) / 2) * factor
  const halfLng = ((b.east - b.west) / 2) * factor
  return { south: lat - halfLat, north: lat + halfLat, west: lng - halfLng, east: lng + halfLng }
}

/** The phone list's sort button: the drawing says «Recientes». */
export function phoneSortLabel(sort: ListSort): string {
  if (sort === 'recomendados') return 'Recientes'
  return EXPLORAR_SORTS.find((s) => s.id === sort)?.label ?? 'Recientes'
}
