// Port of the prototype's footer-surprise test (landing-v14/tests/footer-surprise.test.cjs).
import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createFooterSurprise, MODEL_ASSETS } from '../footerSurprise'

function harness({ reduced = false, width = 390, seed = 0 } = {}) {
  let now = 0, id = 0, scroll = 600
  const callbacks = new Map<number, (t: number) => void>()
  const listeners: Record<string, (e?: unknown) => void> = {}
  const images: any[] = []
  const cls = () => { const set = new Set<string>(); return { add: (n: string) => set.add(n), remove: (n: string) => set.delete(n), contains: (n: string) => set.has(n) } }
  const image = () => ({ classList: cls(), style: { setProperty(n: string, v: string) { (this as any)[n] = v }, removeProperty(n: string) { delete (this as any)[n] } } as any, src: '' })
  const layer = { className: '', clientHeight: width <= 620 ? 470 : 600, classList: cls(), setAttribute() {}, appendChild(i: unknown) { images.push(i) } }
  const footer = { clientWidth: width, appendChild() {} }
  const root = { scrollHeight: 1600, clientHeight: 600 }
  const document = { createElement: () => layer, scrollingElement: root, documentElement: root, hidden: false, addEventListener(n: string, f: any) { listeners[n] = f } }
  const win = { get scrollY() { return scroll }, innerHeight: 600, addEventListener(n: string, f: any) { listeners[n] = f } }
  let s = seed
  createFooterSurprise(footer, 'footer-models/', {
    document, window: win, matchMedia: () => ({ matches: reduced, addEventListener() {} }),
    Image: function () { return image() } as any, performance: { now: () => now },
    requestAnimationFrame(f) { callbacks.set(++id, f); return id }, cancelAnimationFrame(i) { callbacks.delete(i) },
    random: s ? () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } : () => 0.5,
  })
  const frame = (dt = 16) => { now += dt; const f = [...callbacks.values()]; callbacks.clear(); f.forEach((fn) => fn(now)) }
  const go = (y: number, dt: number) => { now += dt; scroll = y; listeners.scroll!(); frame(0) }
  function capture() {
    let max = 0, visible = 0, ever = false
    const seen = new Set<string>(); let ordered: string[] = []
    for (let i = 0; i < 260; i++) {
      frame(); let n = 0; const row: [string, number][] = []
      for (const im of images) {
        if (im.classList.contains('is-airborne')) {
          n++; seen.add(im.src); row.push([im.src, Number(im.style.transform?.match(/translate3d\(([-\d.]+)px/)?.[1]) || 0])
          const m = im.style.transform?.match(/translate3d\([^,]+,(-?[\d.]+)px/)
          if (m) max = Math.max(max, Number.parseFloat(im.style['--size']) + 8 - Number(m[1]))
        }
      }
      if (n) ever = true
      if (n > visible) { visible = n; ordered = row.sort((a, b) => a[1] - b[1]).map((el) => el[0]) }
    }
    expect(callbacks.size).toBe(0)
    expect(images.some((im) => im.classList.contains('is-airborne'))).toBe(false)
    expect(seen.size).toBe(visible)
    return { max, visible, ever, ordered }
  }
  return { go, capture, wheel: (deltaY: number) => listeners.wheel!({ deltaY, deltaMode: 0, ctrlKey: false }), images }
}

describe('footer surprise', () => {
  it('a fast arrival jumps much higher than a slow one, and replays on overscroll', () => {
    const slow = harness(); for (let y = 604; y <= 1000; y += 4) slow.go(y, 45); const s = slow.capture()
    const fast = harness(); fast.go(960, 80); fast.go(1000, 16); const f = fast.capture()
    expect(s.ever && f.ever).toBe(true)
    expect(f.max).toBeGreaterThan(360); expect(f.max).toBeGreaterThan(s.max * 3); expect(f.visible).toBeGreaterThanOrEqual(s.visible)
    fast.wheel(200); expect(fast.capture().ever).toBe(true)
  })
  it('does nothing before the bottom, and nothing with reduced motion', () => {
    const still = harness(); still.go(750, 16); expect(still.capture().ever).toBe(false)
    const reduced = harness({ reduced: true }); reduced.go(1000, 16); reduced.wheel(600); expect(reduced.capture().ever).toBe(false)
  })
  it('a computer arrival jumps over 490 px', () => {
    const d = harness({ width: 1350 }); d.go(1000, 16); expect(d.capture().max).toBeGreaterThan(490)
  })
  it('uses all 19 original miniatures across replays, never twice in one burst', () => {
    const v = harness({ seed: 741 }); v.go(1000, 16); const all = new Set<string>()
    for (let i = 0; i < 30; i++) { if (i) v.wheel(450); const w = v.capture(); expect(w.ever).toBe(true); w.ordered.forEach((a) => all.add(a)); expect(new Set(w.ordered).size).toBe(w.ordered.length) }
    expect(v.images).toHaveLength(19); expect(all.size).toBe(19)
  })
  it('every miniature file exists', () => {
    for (const [name] of MODEL_ASSETS) expect(existsSync(join(__dirname, '../../../../../public/landing/footer-models', name + '.webp'))).toBe(true)
  })
})
