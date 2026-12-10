import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  COLOUR_TOKENS,
  CONCEPT_TYPE_STYLES,
  RADIUS_TOKENS,
  SPACING_TOKENS,
  SHADOW_TOKENS,
} from '@/lib/designTokens'

// UI-01: the /tokens page reads designTokens.ts; the site reads index.css.
// These tests keep the two equal, and pin the concept values the Flutter
// AppColors copy (Oqupa-social-concept DIRECTION.md §3, lib/ui.css).

const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8')
const themeBlock = css.slice(css.indexOf('@theme {'), css.indexOf('@keyframes'))

/** Every `--name: value;` in the @theme block, with var() references resolved. */
function themeVars(): Map<string, string> {
  const raw = new Map<string, string>()
  for (const m of themeBlock.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) raw.set(m[1] as string, (m[2] as string).trim())
  const resolved = new Map<string, string>()
  for (const [k, v] of raw) {
    let value = v
    for (let i = 0; i < 5; i++) {
      const ref = /^var\((--[a-z0-9-]+)\)$/i.exec(value)
      if (!ref) break
      value = raw.get(ref[1] as string) ?? value
    }
    resolved.set(k, value)
  }
  return resolved
}

const vars = themeVars()

describe('design tokens — index.css and the /tokens page agree', () => {
  it('lists every colour defined in index.css, with the same value', () => {
    const cssColours = [...vars.keys()].filter((k) => k.startsWith('--color-')).map((k) => k.slice('--color-'.length))
    const listed = COLOUR_TOKENS.map((t) => t.name)
    expect([...listed].sort()).toEqual([...cssColours, 'white'].sort())
    for (const t of COLOUR_TOKENS) {
      if (t.name === 'white') continue // Tailwind's own white
      expect(vars.get(`--color-${t.name}`)?.toUpperCase(), t.name).toBe(t.hex.toUpperCase())
    }
  })

  it('names every swatch class literally after its token', () => {
    for (const t of COLOUR_TOKENS) expect(t.swatch).toBe(`bg-${t.name}`)
  })

  it('has the radius, spacing and shadow tokens it shows', () => {
    for (const t of [...RADIUS_TOKENS, ...SPACING_TOKENS, ...SHADOW_TOKENS]) {
      expect(vars.get(t.variable), t.variable).toBe(t.value)
    }
  })

  it('has a --text-* size for every concept type style', () => {
    for (const s of CONCEPT_TYPE_STYLES) expect(vars.has(`--text-${s.name}`), s.name).toBe(true)
  })
})

describe('design tokens — the concept values (UI-01)', () => {
  it('adds the concept tints with the concept values', () => {
    expect(vars.get('--color-green-soft')).toBe('#E6EFEA')
    expect(vars.get('--color-green-soft2')).toBe('#D3E3DA')
    expect(vars.get('--color-green-d')).toBe('#2F5746')
    expect(vars.get('--color-orange-soft')).toBe('#FDE9DF')
    expect(vars.get('--color-yellow-soft')).toBe('#FFF1CC')
    expect(vars.get('--color-red-soft')).toBe('#FCE4E6')
  })

  it('keeps the existing brand values (ADR-038)', () => {
    expect(vars.get('--color-cream')).toBe('#FFF9F0')
    expect(vars.get('--color-background')).toBe('#FFF9F0')
    expect(vars.get('--color-primary')).toBe('#F47843')
    expect(vars.get('--color-secondary')).toBe('#3A6A55')
    expect(vars.get('--color-accent')).toBe('#FFCD60')
    expect(vars.get('--color-error')).toBe('#E63946')
    expect(vars.get('--color-boost')).toBe('#F59E0B')
  })

  it('introduces no second cream', () => {
    const creams = [...vars.entries()].filter(([k, v]) => k.startsWith('--color-') && /^#FFF[0-9A-F]{3}$/i.test(v))
    // cream / background, and cream-strong (the existing hover step, the concept's cream2)
    // plus the concept's yellow-soft, which is a yellow tint, not a ground.
    expect(creams.map(([k]) => k).sort()).toEqual([
      '--color-background',
      '--color-background-secondary',
      '--color-cream',
      '--color-cream-strong',
      '--color-yellow-soft',
    ])
  })

  it('uses the concept type scale and a 48 px touch target', () => {
    expect(vars.get('--text-h1')).toBe('28px')
    expect(vars.get('--text-h2')).toBe('22px')
    expect(vars.get('--text-body')).toBe('16px')
    expect(vars.get('--text-label--letter-spacing')).toBe('0.6px')
    expect(vars.get('--text-button--letter-spacing')).toBe('1px')
    expect(vars.get('--spacing-tap')).toBe('48px')
  })
})

describe('/tokens never reaches production', () => {
  it('registers the page only when the build mode is not production', () => {
    const app = readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8')
    expect(app).toMatch(/const TokensPage = import\.meta\.env\.MODE !== 'production'\s*\?\s*lazy\(\(\) => import\('@\/pages\/TokensPage'\)\)\s*:\s*null/)
    expect(app).toMatch(/\{TokensPage && \(\s*<Route path="\/tokens"/)
  })
})
