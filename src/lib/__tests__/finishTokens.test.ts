// WEB-FINISH (ADR-102): the modern finish lives in tokens, with the spec's exact values.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(`${__dirname}/../../index.css`, 'utf8')

describe('finish tokens', () => {
  it('page ground: cream at the top-left to a very light mint at the bottom-right, one diagonal', () => {
    expect(css).toMatch(/--oq-bg-start: #FFF9F0/)
    expect(css).toMatch(/--oq-bg-end: #E6F4EE/)
    expect(css).toMatch(/--oq-bg-angle: 135deg/)
    expect(css).toMatch(/--oq-bg-hold: 10%/)
    expect(css).toMatch(/--oq-bg-page: linear-gradient\(var\(--oq-bg-angle\), var\(--oq-bg-start\) 0%, var\(--oq-bg-start\) var\(--oq-bg-hold\), var\(--oq-bg-end\) 100%\)/)
  })
  it('introduces no second cream', () => {
    const creams = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/#FFF[0-9A-F]{3,5}\b/gi) ?? []
    const allowed = new Set(['#FFF9F0', '#FFF3E1', '#FFF1CC', '#FFFFFF', '#FFF'])
    for (const c of creams) expect(allowed.has(c.toUpperCase())).toBe(true)
  })
  it('shadows are layered and green-tinted, never grey', () => {
    expect(css).toMatch(/--oq-shadow-rest: 0 1px 2px rgba\(31, 58, 46, 0\.06\)/)
    expect(css).toMatch(/--oq-shadow-float: 0 2px 6px rgba\(31, 58, 46, 0\.10\)/)
    expect(css).toMatch(/--oq-edge: inset 0 0 0 1px rgba\(58, 106, 85, 0\.07\)/)
  })
  it('the card shadow tokens point at the finish', () => {
    expect(css).toMatch(/--shadow-card: var\(--oq-shadow-rest\)/)
    expect(css).toMatch(/--shadow-float: var\(--oq-shadow-float\)/)
  })
  it('radii and gaps from the spec', () => {
    for (const t of ['--oq-r-photo: 16px', '--oq-r-card: 24px', '--oq-r-widget: 28px', '--oq-gap-cards: 20px']) expect(css).toContain(t)
  })
})
