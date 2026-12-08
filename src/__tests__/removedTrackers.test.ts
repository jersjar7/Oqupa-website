// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

/**
 * Trackers the website no longer uses, and must not quietly come back
 * (Jerson, 2026-12-07):
 *   - Metricool: "no longer used on the website" — removed, not gated.
 *   - The TikTok pixel: "We don't even use that TikTok tracker at all".
 *
 * Bringing either back is a decision: it needs the cookie banner's text, the
 * privacy page and the consent switch (lib/analyticsSuppression.ts) updated
 * together. This test makes that impossible to miss.
 *
 * Only the TikTok *tracker* is banned. The /tiktok short link and
 * utm_source=tiktok attribution are about TikTok the social network and stay.
 */
const root = resolve(__dirname, '../..')

const BANNED: Array<[string, RegExp]> = [
  ['Metricool', /metricool|beTracker/i],
  ['TikTok pixel', /analytics\.tiktok\.com|tiktokw\.us|TiktokAnalyticsObject|\bttq\b/],
]

/** Source files that ship: everything under src/ except tests, plus the page shell and hosting config. */
function shippedFiles(): string[] {
  const out: string[] = [resolve(root, 'index.html'), resolve(root, 'firebase.json')]
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) {
        if (name !== '__tests__') walk(full)
      } else if (/\.(ts|tsx|js|jsx|css|html|json)$/.test(name) && !/\.test\./.test(name)) {
        out.push(full)
      }
    }
  }
  walk(resolve(root, 'src'))
  walk(resolve(root, 'public'))
  return out
}

describe('removed trackers stay removed', () => {
  const files = shippedFiles()

  it('scans the shipped sources (sanity check: the switch and the banner are in the list)', () => {
    const rel = files.map((f) => relative(root, f))
    expect(rel).toContain('src/lib/analyticsSuppression.ts')
    expect(rel).toContain('src/components/consent/CookieBanner.tsx')
    expect(rel).toContain('index.html')
  })

  it.each(BANNED)('%s appears nowhere in the shipped code, page or security policy', (_name, pattern) => {
    const hits = files
      .filter((f) => pattern.test(readFileSync(f, 'utf8')))
      .map((f) => relative(root, f))
    expect(hits).toEqual([])
  })

  it('the cookie banner names only Meta and Google Analytics', () => {
    const banner = readFileSync(resolve(root, 'src/components/consent/CookieBanner.tsx'), 'utf8')
    expect(banner.replace(/\s+/g, ' ')).toContain(
      'Con tu permiso usamos cookies de Meta y Google Analytics para medir nuestros anuncios y cómo se usa Oqupa.',
    )
  })
})
