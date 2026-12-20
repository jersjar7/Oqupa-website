// PROD-5 go-live proof: the Publicar preview said «S/ 185,000» while every other
// screen said «S/. 185,000». Soles are written «S/.» everywhere, from one formatter.
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { formatMoney } from '../formatters'

// Filter boxes and chips label their unit with a bare «S/» (drawn that way); prices never do.
const FILTER_UNITS = ['FiltrosPanel.tsx', 'explorar.ts', 'phoneExplorar.ts']

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) { if (name !== '__tests__') walk(p, out) }
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(p)
  }
  return out
}

describe('formatMoney', () => {
  it('writes soles as S/. and dollars as US$, with thousands commas', () => {
    expect(formatMoney(185000, 'PEN')).toBe('S/. 185,000')
    expect(formatMoney(185000, 'USD')).toBe('US$ 185,000')
    expect(formatMoney(1400.4, 'PEN')).toBe('S/. 1,400')
  })
})

describe('soles are never hand-written without the dot', () => {
  it('no source file writes «S/ » before an amount', () => {
    const bad: string[] = []
    for (const f of walk('src')) {
      if (FILTER_UNITS.some((n) => f.endsWith(n))) continue
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return
        if (/S\/ (?:\$\{|\{|\d)/.test(line) || /(?:symbol|sym|currency) = .*'S\/'(?!\.)/.test(line)) bad.push(`${f}:${i + 1}`)
      })
    }
    expect(bad).toEqual([])
  })
})
