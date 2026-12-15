// LST-07b — link previews for an inmobiliaria's page, an asesor's profile and
// an owner report.
//
// Firebase Hosting sends those addresses to renderListingMeta, which gives a
// link-preview fetcher (WhatsApp, iMessage, Facebook) the page's own title and
// picture and a person the website. Pinned here:
//   - /inmobiliaria/**, /a/**, /informe/** and a page address (/<slug>) reach
//     the function; /i/** and /qr/** reach companyPageLink; /og/** stays
//     listingPreviewImage (it draws these pictures too);
//   - the website's own one-word routes never go through a function: every
//     one-word route in App.tsx is in the rule above the page-address rule,
//     and none of them can be taken as a page address (pageAddress.ts);
//   - all of it sits above the website fallback, which would otherwise win.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { slugError } from '../../src/app/features/inmobiliaria/lib/pageAddress'

const root = join(__dirname, '..', '..')
type Rewrite = { source?: string; regex?: string; destination?: string; function?: { functionId: string; region: string } }
const hosting = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8')).hosting
const rewrites: Rewrite[] = hosting.rewrites

/** The first rule a path meets, as Hosting reads them: in order, globs for `source`, RE2 for `regex`. */
function firstRule(path: string): Rewrite | undefined {
  return rewrites.find((r) => {
    if (r.regex) return new RegExp(r.regex).test(path)
    const src = r.source ?? ''
    if (src === '/!(assets)') return /^\/[^/]+$/.test(path) && path !== '/assets'
    if (src === '/!(assets)/**') return /^\/[^/]+\/.+/.test(path) && !path.startsWith('/assets/')
    if (src.endsWith('/**')) return path.startsWith(src.slice(0, -2))
    return path === src
  })
}
const target = (path: string) => {
  const r = firstRule(path)
  return r?.function?.functionId ?? r?.destination
}

// One-word routes in App.tsx: <Route path="/explorar" …>, and the first word of "/informe/:reportId".
const appRoutes = Array.from(readFileSync(join(root, 'src', 'App.tsx'), 'utf8').matchAll(/path="\/([a-z0-9-]+)/g), (m) => m[1])

describe('LST-07b page previews: Hosting rewrites', () => {
  it.each([
    ['/sol-del-norte', 'renderListingMeta'],
    ['/sol-del-norte/', 'renderListingMeta'],
    ['/inmobiliaria/abc123', 'renderListingMeta'],
    ['/a/lucia-paredes', 'renderListingMeta'],
    ['/informe/AbCdEfGhIjKlMnOpQrStUv', 'renderListingMeta'],
    ['/property/l1', 'renderListingMeta'],
    ['/i/abcdefg', 'companyPageLink'],
    ['/qr/i/abcdefg.png', 'companyPageLink'],
    ['/og/p/agency/inm1/0123456789abcdef.jpg', 'listingPreviewImage'],
  ])('%s → %s', (path, fn) => {
    expect(target(path)).toBe(fn)
  })

  it('every one-word website route goes straight to the website, and can never be a page address', () => {
    const words = [...new Set(appRoutes)]
    expect(words.length).toBeGreaterThan(10)
    for (const w of words) {
      expect([w, target(`/${w}`)]).toEqual([w, '/index.html'])
      expect([w, slugError(w)]).not.toEqual([w, null])
    }
  })

  it('paths that are no page address stay on the website fallback', () => {
    for (const p of ['/Sol_Del_Norte', '/app/listings', '/explorar/x', '/favicon.ico.missing']) {
      expect([p, target(p)]).toEqual([p, '/index.html'])
    }
  })

  it('the new rules sit above the website fallback', () => {
    const at = (pred: (r: Rewrite) => boolean) => rewrites.findIndex(pred)
    const fallback = at((r) => r.source === '/!(assets)')
    for (const src of ['/i/**', '/qr/**', '/inmobiliaria/**', '/a/**', '/informe/**']) {
      const i = at((r) => r.source === src)
      expect([src, i >= 0 && i < fallback]).toEqual([src, true])
    }
    const routesRule = at((r) => r.destination === '/index.html' && !!r.regex)
    const slugRule = at((r) => !!r.regex && r.function?.functionId === 'renderListingMeta')
    expect(routesRule).toBeGreaterThanOrEqual(0)
    expect(routesRule).toBeLessThan(slugRule)
    expect(slugRule).toBeLessThan(fallback)
  })

  it('the function-served pages keep their own cache headers, not the website\'s no-cache', () => {
    const rule = hosting.headers.find((h: { source?: string }) => h.source?.startsWith('/!(assets|property|og'))
    for (const word of ['inmobiliaria', 'a', 'informe', 'i', 'qr']) expect(rule.source).toContain(`|${word}`)
  })
})
