// PRO-12 — the circle crop's arithmetic (w-photo-crop, m-w-photo-crop-ios):
// the circle is always covered by the photo, and what is drawn is what is kept.
import { describe, it, expect } from 'vitest'
import { baseScale, clampOffset, cropRect, MAX_ZOOM, clampZoom, zoomAround } from '../cropMath'

describe('cropMath', () => {
  it('at zoom 1 the short side of the photo just covers the circle', () => {
    expect(baseScale({ w: 1000, h: 500 }, 250)).toBe(0.5)
    expect(baseScale({ w: 300, h: 600 }, 300)).toBe(1)
  })

  it('never lets the photo move off the circle', () => {
    // 1000×500 at scale 0.5 → 500×250 on screen, circle 250: may move 125 sideways, 0 up/down.
    expect(clampOffset({ x: 400, y: 40 }, { w: 1000, h: 500 }, 250, 1)).toEqual({ x: 125, y: 0 })
    expect(clampOffset({ x: -400, y: -40 }, { w: 1000, h: 500 }, 250, 1)).toEqual({ x: -125, y: 0 })
    // Zoomed ×2 → 1000×500: 375 sideways, 125 up/down.
    expect(clampOffset({ x: 10, y: 200 }, { w: 1000, h: 500 }, 250, 2)).toEqual({ x: 10, y: 125 })
  })

  it('keeps the zoom between 1 and the most', () => {
    expect(clampZoom(0.2)).toBe(1)
    expect(clampZoom(99)).toBe(MAX_ZOOM)
    expect(clampZoom(Number.NaN)).toBe(1)
  })

  it('centred at zoom 1 keeps the middle square of the photo', () => {
    expect(cropRect({ w: 1000, h: 500 }, 250, 1, { x: 0, y: 0 })).toEqual({ sx: 250, sy: 0, size: 500 })
  })

  it('moving the photo right keeps more of its left side', () => {
    const r = cropRect({ w: 1000, h: 500 }, 250, 1, { x: 125, y: 0 })
    expect(r).toEqual({ sx: 0, sy: 0, size: 500 })
  })

  it('zooming keeps a smaller square inside the photo', () => {
    const r = cropRect({ w: 1000, h: 500 }, 250, 2, { x: 0, y: 0 })
    expect(r.size).toBe(250)
    expect(r.sx).toBe(375)
    expect(r.sy).toBe(125)
  })

  it('the kept square never leaves the photo, even from an offset that was not clamped', () => {
    const r = cropRect({ w: 1000, h: 500 }, 250, 1, { x: 9999, y: -9999 })
    expect(r.sx).toBeGreaterThanOrEqual(0)
    expect(r.sy).toBeGreaterThanOrEqual(0)
    expect(r.sx + r.size).toBeLessThanOrEqual(1000)
    expect(r.sy + r.size).toBeLessThanOrEqual(500)
  })

  it('zooming around a point keeps that point under the fingers', () => {
    // Zoom ×2 around the circle's centre leaves the offset doubled.
    expect(zoomAround({ x: 10, y: 0 }, 1, 2, { x: 0, y: 0 })).toEqual({ x: 20, y: 0 })
    // Around the point under the fingers: that point stays put.
    expect(zoomAround({ x: 0, y: 0 }, 1, 2, { x: 50, y: 0 })).toEqual({ x: -50, y: 0 })
  })
})
