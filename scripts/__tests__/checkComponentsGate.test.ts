// The staging-only /components page must never ship in a production build
// (UI-03). The real check runs on the built dist in CI, right after the
// production build; these tests pin how it decides.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { componentsPageLeaks } from '../checkComponentsGate'

let dist: string
beforeEach(() => { dist = mkdtempSync(join(tmpdir(), 'gate-')); mkdirSync(join(dist, 'assets')) })
afterEach(() => rmSync(dist, { recursive: true, force: true }))

describe('componentsPageLeaks', () => {
  it('a clean production build passes', () => {
    writeFileSync(join(dist, 'assets', 'index-abc.js'), 'console.log("hola")')
    expect(componentsPageLeaks(dist)).toEqual([])
  })

  it('finds a ComponentsPage chunk by name', () => {
    writeFileSync(join(dist, 'assets', 'ComponentsPage-x1.js'), '')
    expect(componentsPageLeaks(dist)).toEqual(['assets/ComponentsPage-x1.js'])
  })

  it('finds the page inlined into another chunk by its marker', () => {
    writeFileSync(join(dist, 'assets', 'index-abc.js'), 'x={"data-testid":"live-loading"}')
    expect(componentsPageLeaks(dist)).toEqual(['assets/index-abc.js'])
  })

  it('a missing dist is an error, never a pass', () => {
    expect(() => componentsPageLeaks(join(dist, 'nope'))).toThrow()
  })
})
