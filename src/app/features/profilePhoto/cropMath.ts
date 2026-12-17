// PRO-12 — the circle crop's arithmetic, shared by the computer window
// (w-photo-crop: drag and a zoom bar) and the phone (m-w-photo-crop-ios: two
// fingers). Offsets are in screen pixels, from the circle's centre to the
// photo's centre. The photo always covers the circle.

export interface Size { w: number; h: number }
export interface Point { x: number; y: number }

/** The most the zoom bar (or two fingers) can enlarge the photo. */
export const MAX_ZOOM = 4

/** The scale at which the photo's short side just covers the circle. */
export function baseScale(img: Size, circle: number): number {
  return circle / Math.min(img.w, img.h)
}

export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return 1
  return Math.min(MAX_ZOOM, Math.max(1, z))
}

/** Keeps the circle covered: the photo may not move past its own edges. */
export function clampOffset(o: Point, img: Size, circle: number, zoom: number): Point {
  const s = baseScale(img, circle) * clampZoom(zoom)
  const mx = Math.max(0, (img.w * s - circle) / 2)
  const my = Math.max(0, (img.h * s - circle) / 2)
  const c = (v: number, m: number) => Math.min(m, Math.max(-m, v)) + 0 // + 0: never -0
  return { x: c(o.x, mx), y: c(o.y, my) }
}

/**
 * The new offset after zooming from `from` to `to` around `focal` (a point
 * relative to the circle's centre): that point of the photo stays put.
 */
export function zoomAround(o: Point, from: number, to: number, focal: Point): Point {
  const k = to / from
  return { x: focal.x - (focal.x - o.x) * k, y: focal.y - (focal.y - o.y) * k }
}

/** The square of the photo (in its own pixels) that the circle shows. */
export function cropRect(img: Size, circle: number, zoom: number, offset: Point): { sx: number; sy: number; size: number } {
  const z = clampZoom(zoom)
  const o = clampOffset(offset, img, circle, z)
  const s = baseScale(img, circle) * z
  const size = circle / s
  const sx = Math.min(img.w - size, Math.max(0, img.w / 2 - o.x / s - size / 2))
  const sy = Math.min(img.h - size, Math.max(0, img.h / 2 - o.y / s - size / 2))
  return { sx, sy, size }
}
