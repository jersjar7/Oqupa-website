/* global console, process */
// Runs after every `npm run build` (npm "postbuild"): three.js and the 3D models belong to the
// landing alone. The built entry page and the shared chunks must never reference the three.js file,
// or every page would pay for it. Fails the build when they do, or when the three.js chunk is missing.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const fail = (m) => { console.error(`check-three-isolated: ${m}`); process.exit(1) }
if (!existsSync(join(dist, 'index.html'))) fail('dist/index.html not found — run after vite build')
const files = readdirSync(join(dist, 'assets'))
const three = files.find((f) => /^three-.*\.js$/.test(f))
if (!three) fail('no three-*.js chunk in dist/assets — the landing engine is no longer split out')
const shared = /^(index|react-vendor|vendor|firebase.*|query|ui|forms|motion|dnd|image|stripe|mapbox)-.*\.js$/
const entry = [['index.html', readFileSync(join(dist, 'index.html'), 'utf8')],
  ...files.filter((f) => shared.test(f)).map((f) => [f, readFileSync(join(dist, 'assets', f), 'utf8')])]
const leaks = entry.filter(([, body]) => body.includes(three)).map(([n]) => n)
if (leaks.length) fail(`${leaks.join(', ')} reference ${three} — three.js would load on every page`)
console.log(`check-three-isolated: ok (${three} referenced by none of ${entry.length} entry files)`)
