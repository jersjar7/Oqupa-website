// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * PUB-06 and NOT-03: two addresses served by Cloud Functions, not the app.
 * /og/{listingId}/{hash}.jpg is a listing's link-preview picture (WhatsApp,
 * Messenger, iMessage fetch it); /correo/baja is the email unsubscribe page
 * and the one-click unsubscribe POST mail apps send. Each must be rewritten
 * before the app's catch-all, or the app's HTML answers instead; and the
 * picture must not get the app's no-cache header, which would make the CDN
 * ask the renderer again for every chat preview.
 */
type Rewrite = { source: string; function?: { functionId: string; region: string }; destination?: string }
type Header = { source: string; headers: { key: string; value: string }[] }
const hosting = JSON.parse(readFileSync(resolve(__dirname, '../../firebase.json'), 'utf8')).hosting as {
  rewrites: Rewrite[]
  headers: Header[]
}

const indexOf = (source: string) => hosting.rewrites.findIndex((r) => r.source === source)
const firstCatchAll = hosting.rewrites.findIndex((r) => r.destination === '/index.html')

describe('function rewrites', () => {
  it.each([
    ['/og/**', 'listingPreviewImage'],
    ['/correo/baja', 'mailUnsubscribe'],
  ])('%s goes to %s in southamerica-east1, before the app catch-all', (source, functionId) => {
    const i = indexOf(source)
    expect(i).toBeGreaterThanOrEqual(0)
    expect(hosting.rewrites[i]?.function).toEqual({ functionId, region: 'southamerica-east1' })
    expect(i).toBeLessThan(firstCatchAll)
  })

  it('the preview picture keeps its own cache header (no app no-cache rule matches /og/)', () => {
    const noCache = hosting.headers.filter((h) => h.headers.some((x) => x.key === 'Cache-Control' && x.value === 'no-cache'))
    // Only a multi-segment pattern can match /og/{id}/{hash}.jpg.
    const deep = noCache.filter((h) => h.source.endsWith('/**'))
    expect(deep.length).toBeGreaterThan(0)
    for (const h of deep) expect(h.source).toMatch(/^\/!\([^)]*\bog\b[^)]*\)\/\*\*$/)
  })
})
