// PRO-12 — the circle crop's arithmetic, shared by the computer window
// (w-photo-crop: drag and a zoom bar) and the phone (m-w-photo-crop-ios: two
// fingers). Offsets are in screen pixels, from the circle's centre to the
// photo's centre. The photo always covers the circle.

export interface Size { w: number; h: number }
export interface Point { x: number; y: number }
/**
 * PRO-14: the kept shape on screen. A number is a circle (or square) of that
 * side; the logo's rounded square and the cover's 3:1 band are frames too.
 */
export type Frame = number | Size

const frameOf = (f: Frame): Size => (typeof f === 'number' ? { w: f, h: f } : f)

/** The most the zoom bar (or two fingers) can enlarge the photo. */
export const MAX_ZOOM = 4

/** The scale at which the photo just covers the frame (for a circle: its short side covers it). */
export function baseScale(img: Size, circle: Frame): number {
  const f = frameOf(circle)
  return Math.max(f.w / img.w, f.h / img.h)
}

export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return 1
  return Math.min(MAX_ZOOM, Math.max(1, z))
}

/** Keeps the frame covered: the photo may not move past its own edges. */
export function clampOffset(o: Point, img: Size, circle: Frame, zoom: number): Point {
  const f = frameOf(circle)
  const s = baseScale(img, circle) * clampZoom(zoom)
  const mx = Math.max(0, (img.w * s - f.w) / 2)
  const my = Math.max(0, (img.h * s - f.h) / 2)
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
  const r = cropFrameRect(img, circle, zoom, offset)
  return { sx: r.sx, sy: r.sy, size: r.sw }
}

/** The part of the photo (in its own pixels) that the frame shows. */
export function cropFrameRect(img: Size, frame: Frame, zoom: number, offset: Point): { sx: number; sy: number; sw: number; sh: number } {
  const f = frameOf(frame)
  const z = clampZoom(zoom)
  const o = clampOffset(offset, img, frame, z)
  const s = baseScale(img, frame) * z
  const sw = Math.min(img.w, f.w / s)
  const sh = Math.min(img.h, f.h / s)
  const sx = Math.min(img.w - sw, Math.max(0, img.w / 2 - o.x / s - sw / 2))
  const sy = Math.min(img.h - sh, Math.max(0, img.h / 2 - o.y / s - sh / 2))
  return { sx, sy, sw, sh }
}
