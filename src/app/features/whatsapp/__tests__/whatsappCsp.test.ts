import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * WA-01 on the hosted site: Meta's JavaScript SDK must be allowed by the
 * Content-Security-Policy in firebase.json, or Embedded Signup silently never
 * opens (the paid-ads landmine: the pixel shipped and sent nothing for a day
 * because the CSP was not changed in the same commit). The dev server sends
 * no CSP, so only this test notices.
 */
function policy(): Record<string, string[]> {
  const cfg = JSON.parse(readFileSync(join(process.cwd(), 'firebase.json'), 'utf8'))
  const headers = cfg.hosting.headers.flatMap((h: { headers: { key: string; value: string }[] }) => h.headers)
  const csp = headers.find((h: { key: string }) => h.key === 'Content-Security-Policy')?.value as string
  return Object.fromEntries(
    csp.split(';').map((d) => d.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]),
  )
}

describe('CSP for Meta\'s Embedded Signup', () => {
  it('the SDK script loads', () => {
    expect(policy()['script-src']).toContain('https://connect.facebook.net')
  })

  it('the SDK\'s frames on facebook.com are allowed', () => {
    expect(policy()['frame-src']).toEqual(expect.arrayContaining([
      'https://www.facebook.com', 'https://web.facebook.com', 'https://staticxx.facebook.com',
    ]))
  })

  it('the SDK may call facebook.com and the Graph API', () => {
    expect(policy()['connect-src']).toEqual(expect.arrayContaining([
      'https://www.facebook.com', 'https://connect.facebook.net', 'https://graph.facebook.com',
    ]))
  })

  it('no wildcard for Meta: only the hosts the SDK uses', () => {
    for (const d of ['script-src', 'frame-src', 'connect-src']) {
      expect(policy()[d]).not.toContain('https://*.facebook.com')
    }
  })
})
