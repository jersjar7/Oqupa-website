// PRO-14 (F56 w-logo-crop, F57 w-cover-crop) — the same crop for a frame that
// is not a circle: the logo's rounded square and the cover's 3:1 band. The
// frame is always covered by the photo, and what is drawn is what is kept.
import { describe, it, expect } from 'vitest'
import { baseScale, clampOffset, cropFrameRect, cropRect } from '../cropMath'

const band = { w: 520, h: 520 / 3 }

describe('a 3:1 frame (the cover)', () => {
  it('at zoom 1 the photo just covers the frame, by its width or its height', () => {
    // 2400×1600: by width 520/2400 = 0.2167 covers the height (1600·0.2167 = 347 ≥ 173).
    expect(baseScale({ w: 2400, h: 1600 }, band)).toBeCloseTo(520 / 2400)
    // A very wide 3000×600: by height 173.3/600.
    expect(baseScale({ w: 3000, h: 600 }, band)).toBeCloseTo(band.h / 600)
  })
  it('the photo never moves off the frame', () => {
    const s = 520 / 2400
    const my = (1600 * s - band.h) / 2
    expect(clampOffset({ x: 50, y: 999 }, { w: 2400, h: 1600 }, band, 1)).toEqual({ x: 0, y: my })
  })
  it('centred at zoom 1 keeps the middle band, three times as wide as tall', () => {
    const r = cropFrameRect({ w: 2400, h: 1600 }, band, 1, { x: 0, y: 0 })
    expect(r.sw).toBeCloseTo(2400)
    expect(r.sh).toBeCloseTo(800)
    expect(r.sx).toBeCloseTo(0)
    expect(r.sy).toBeCloseTo(400)
  })
  it('zoomed ×2 keeps half the width', () => {
    const r = cropFrameRect({ w: 2400, h: 1600 }, band, 2, { x: 0, y: 0 })
    expect(r.sw).toBeCloseTo(1200)
    expect(r.sh).toBeCloseTo(400)
  })
})

describe('a square frame is the circle crop', () => {
  it('the same rectangle as cropRect', () => {
    const r = cropFrameRect({ w: 1000, h: 500 }, { w: 250, h: 250 }, 1, { x: 0, y: 0 })
    expect({ sx: r.sx, sy: r.sy, size: r.sw }).toEqual(cropRect({ w: 1000, h: 500 }, 250, 1, { x: 0, y: 0 }))
    expect(r.sh).toBe(r.sw)
  })
})
