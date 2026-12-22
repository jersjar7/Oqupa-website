// three.js and the 3D models belong to the landing alone: no other page may pay for them.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

const src = resolve(__dirname, '../../../..')
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === '__tests__' ? [] : walk(p)) : [p] })

describe('three.js stays inside the landing', () => {
  it('only the landing engine imports it', () => {
    const bad = walk(src).filter((f) => /\.(ts|tsx|js)$/.test(f) && !f.includes('/landing56/engine/')).filter((f) => /from ['"](three|meshoptimizer)/.test(readFileSync(f, 'utf8')))
    expect(bad).toEqual([])
  })
  it('the landing page loads its scroll director, and the home route loads the landing, only dynamically', () => {
    const page = readFileSync(resolve(src, 'app/features/landing56/Landing56.tsx'), 'utf8')
    expect(page).not.toMatch(/^import .*engine\/runtime/m)
    expect(page).toMatch(/import\('\.\/engine\/runtime\.js'\)/)
    const home = readFileSync(resolve(src, 'app/features/mapFirst/HomeRoute.tsx'), 'utf8')
    expect(home).not.toMatch(/^import .*landing56\/Landing56/m)
    expect(home).toMatch(/lazy\(\(\) => import\('@\/app\/features\/landing56\/Landing56'\)\)/)
  })
  // The built-site check (entry page and shared chunks never reference three.js) runs after every
  // build: scripts/check-three-isolated.mjs, npm "postbuild". It needs a fresh dist, which tests lack.
})
