// NEG-13 (ADR-086): one person, one account. Nothing on the website offers to
// change account: no switcher component, no "Trabajas como", no "Cambiar de
// cuenta". A guard over the source, so a switcher cannot come back unnoticed.
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SRC = resolve(__dirname, '../../../../')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === '__tests__' ? [] : files(p)
    return /\.(tsx?|jsx?)$/.test(n) ? [p] : []
  })
}

describe('no account switcher on the website', () => {
  const all = files(SRC)
  it('reads the source', () => { expect(all.length).toBeGreaterThan(100) })
  it.each([/AgencySwitcher/, /Trabajas como/, /Cambiar de cuenta/i, /Crear otra inmobiliaria/, /ChevronsUpDown/])('nothing matches %s', (re) => {
    expect(all.filter((f) => re.test(readFileSync(f, 'utf8'))).map((f) => f.slice(SRC.length))).toEqual([])
  })
})
