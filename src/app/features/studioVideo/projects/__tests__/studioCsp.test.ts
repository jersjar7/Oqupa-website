import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** STU-WEB-PROJ: the video page plays a signed link on the Studio bucket (R2) in <video>, so media-src names it; only the hosted site notices. */
function policy(): Record<string, string[]> {
  const cfg = JSON.parse(readFileSync(join(process.cwd(), 'firebase.json'), 'utf8'))
  const headers = cfg.hosting.headers.flatMap((h: { headers: { key: string; value: string }[] }) => h.headers)
  const csp = headers.find((h: { key: string }) => h.key === 'Content-Security-Policy')?.value as string
  return Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]))
}

describe('CSP for the video page', () => {
  it('plays video and posters from the Studio bucket, and nothing else new', () => {
    const p = policy()
    expect(p['media-src']).toEqual(expect.arrayContaining(["'self'", 'https://*.r2.cloudflarestorage.com']))
    expect(p['media-src']).not.toContain('*')
    expect(p['media-src']).not.toContain('http:')
    expect(p['img-src']).toContain('https://*.r2.cloudflarestorage.com')
    expect(p['connect-src']).toContain('https://*.r2.cloudflarestorage.com') // Descargar fetches the file
    expect(p['default-src']).toEqual(["'self'"])
  })
})
