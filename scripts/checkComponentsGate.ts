// Fails when a production build contains the staging-only /components page
// (UI-03). App.tsx loads it only when MODE !== 'production'; this proves the
// built files agree. Run after `npm run build` (CI does, see deploy.yml):
//
//   npm run build && npm run check:components-gate
//
// It looks for a ComponentsPage chunk and for a marker only that page holds
// (its live-demo test ids), in case a bundler change inlines it elsewhere.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const MARKERS = ['"live-loading"', '"live-code"', '"live-phone"', '"live-photos"', '"live-status"']

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

/** Files in `dist` that carry the /components page; [] when it is clean. */
export function componentsPageLeaks(dist: string): string[] {
  if (!statSync(dist, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`No build at ${dist}`)
  return walk(dist)
    .filter((p) => /\.(js|mjs|html)$/.test(p))
    .filter((p) => /ComponentsPage/.test(p) || MARKERS.some((m) => readFileSync(p, 'utf8').includes(m)))
    .map((p) => relative(dist, p))
    .sort()
}

if (process.argv[1]?.endsWith('checkComponentsGate.ts')) {
  const dist = process.argv[2] ?? 'dist'
  const leaks = componentsPageLeaks(dist)
  if (leaks.length) {
    console.error(`The staging-only /components page is in this production build:\n  ${leaks.join('\n  ')}`)
    process.exit(1)
  }
  console.log(`OK: no /components page in ${dist}`)
}
