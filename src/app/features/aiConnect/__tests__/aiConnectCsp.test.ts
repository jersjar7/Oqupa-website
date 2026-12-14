import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * AI-00 on the hosted site: /app/conectar-ia calls the MCP spike server on
 * staging. The dev server sends no CSP, so only this test notices if the
 * hosted policy blocks it (hostile review R1-1: every connection failed).
 */
function policy(): Record<string, string[]> {
  const cfg = JSON.parse(readFileSync(join(process.cwd(), 'firebase.json'), 'utf8'))
  const headers = cfg.hosting.headers.flatMap((h: { headers: { key: string; value: string }[] }) => h.headers)
  const csp = headers.find((h: { key: string }) => h.key === 'Content-Security-Policy')?.value as string
  return Object.fromEntries(
    csp.split(';').map((d) => d.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]),
  )
}

describe('CSP for the AI consent page', () => {
  it('the staging MCP server can be called, by its exact address (no *.run.app wildcard)', () => {
    const c = policy()['connect-src'] ?? []
    expect(c).toContain('https://mcp-spike-324931340315.southamerica-east1.run.app')
    expect(c.some((s) => s.includes('*.run.app'))).toBe(false)
  })
})
