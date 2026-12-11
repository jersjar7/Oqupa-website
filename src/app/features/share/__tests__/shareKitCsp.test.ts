import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * IA-02 on the hosted site: the Content-Security-Policy in firebase.json must
 * let the Compartir window fetch kit files (Descargar) and print the ficha
 * from a blob in a hidden frame (Imprimir). The dev server sends no CSP, so
 * only this test notices if either is taken away.
 */
function policy(): Record<string, string[]> {
  const cfg = JSON.parse(readFileSync(join(process.cwd(), 'firebase.json'), 'utf8'))
  const headers = cfg.hosting.headers.flatMap((h: { headers: { key: string; value: string }[] }) => h.headers)
  const csp = headers.find((h: { key: string }) => h.key === 'Content-Security-Policy')?.value as string
  return Object.fromEntries(
    csp.split(';').map((d) => d.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]),
  )
}

describe('CSP for the Compartir window', () => {
  it('kit files on both image hosts can be fetched', () => {
    expect(policy()['connect-src']).toEqual(expect.arrayContaining(['https://images.oqupa.com', 'https://images-staging.oqupa.com']))
  })

  it('the ficha can be printed from a blob frame', () => {
    expect(policy()['frame-src']).toContain('blob:')
  })
})
