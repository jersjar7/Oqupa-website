// three.js and the 3D models belong to the landing alone: no other page may pay for them.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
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
  const dist = resolve(__dirname, '../../../../../dist')
  it.skipIf(!existsSync(join(dist, 'index.html')))('in the built site, the first page and its chunks never reference the three.js file', () => {
    const files = readdirSync(join(dist, 'assets'))
    const three = files.find((f) => /^three-.*\.js$/.test(f))
    expect(three).toBeTruthy()
    const entry = [readFileSync(join(dist, 'index.html'), 'utf8'), ...files.filter((f) => /^(index|react-vendor|vendor|firebase.*|query|ui|forms|motion|dnd|image|stripe|mapbox)-.*\.js$/.test(f)).map((f) => readFileSync(join(dist, 'assets', f), 'utf8'))]
    for (const body of entry) expect(body).not.toContain(three as string)
  })
})
