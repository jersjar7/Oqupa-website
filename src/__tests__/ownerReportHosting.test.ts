// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * NEG-05 — oqupa.com/informe/<reportId> is the website's page, always: the app
 * never claims it (iPhone link file and Android intent filter claim
 * /property/* only, LST-13), no function rewrite takes it, and search engines
 * are told not to index it (the link is a private key, spec 04 §4.1).
 */
type Rewrite = { source: string; function?: unknown; destination?: string }
type Header = { source: string; headers: { key: string; value: string }[] }
const root = resolve(__dirname, '../..')
const hosting = JSON.parse(readFileSync(resolve(root, 'firebase.json'), 'utf8')).hosting as {
  rewrites: Rewrite[]
  headers: Header[]
}
const aasa = JSON.parse(readFileSync(resolve(root, 'public/.well-known/apple-app-site-association'), 'utf8')) as {
  applinks: { details: Array<{ paths: string[] }> }
}

/** Firebase's glob for one source, as far as these rules need: ** any path, * one segment, !(a|b) not those. */
function matches(source: string, path: string): boolean {
  const re = source
    .replace(/[.+^${}()|[\]\\]/g, (c) => (c === '(' || c === ')' || c === '|' ? c : `\\${c}`))
    .replace(/!\(([^)]*)\)/g, (_, alts: string) => `(?!(?:${alts})(?:/|$))[^/]+`)
    .replace(/\*\*/g, '§')
    .replace(/\*/g, '[^/]*')
    .replace(/§/g, '.*')
  return new RegExp(`^${re}$`).test(path)
}

const REPORT = '/informe/abcdefghijklmnopqrstuv'

describe('the owner report address', () => {
  it('is served the app (index.html), not a function', () => {
    const first = hosting.rewrites.find((r) => matches(r.source, REPORT))
    expect(first?.destination).toBe('/index.html')
    expect(first?.function).toBeUndefined()
  })

  it('tells search engines not to index or follow it', () => {
    const rules = hosting.headers.filter((h) => matches(h.source, REPORT))
    const robots = rules.flatMap((h) => h.headers).filter((x) => x.key === 'X-Robots-Tag')
    expect(robots.map((x) => x.value)).toEqual(['noindex, nofollow'])
  })

  it('keeps the no-cache rule, so an old release never answers it', () => {
    const rules = hosting.headers.filter((h) => matches(h.source, REPORT))
    expect(rules.some((h) => h.headers.some((x) => x.key === 'Cache-Control' && x.value === 'no-cache'))).toBe(true)
  })

  it('is never claimed by the app on iPhone', () => {
    const paths = aasa.applinks.details.flatMap((d) => d.paths)
    expect(paths.some((p) => matches(p.replace(/\*$/, '**'), REPORT))).toBe(false)
  })
})

describe('the glob reader used above', () => {
  it('reads the rules the way Firebase does', () => {
    expect(matches('/!(assets)/**', REPORT)).toBe(true)
    expect(matches('/!(assets)/**', '/assets/x.js')).toBe(false)
    expect(matches('/property/**', REPORT)).toBe(false)
    expect(matches('/informe/**', REPORT)).toBe(true)
  })
})
