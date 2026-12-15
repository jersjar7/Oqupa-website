import type { Bounds } from '@/lib/map/mapPoint'
import type { ListingWithProperty } from '@/types/explore'

/** The box around the listings' public points, for a map to open on. */
export function boundsOf(items: readonly ListingWithProperty[]): Bounds | undefined {
  const pts = items
    .map((i) => ({ lat: i.listing.displayLatitude ?? i.property.location?.latitude, lng: i.listing.displayLongitude ?? i.property.location?.longitude }))
    .filter((p): p is { lat: number; lng: number } => Number.isFinite(p.lat) && Number.isFinite(p.lng))
  if (pts.length === 0) return undefined
  const pad = pts.length === 1 ? 0.01 : 0
  return {
    south: Math.min(...pts.map((p) => p.lat)) - pad,
    north: Math.max(...pts.map((p) => p.lat)) + pad,
    west: Math.min(...pts.map((p) => p.lng)) - pad,
    east: Math.max(...pts.map((p) => p.lng)) + pad,
  }
}
