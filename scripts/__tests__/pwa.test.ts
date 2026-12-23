// STU-PWA — installable, light: manifest + icons + iPhone tags, and no service worker.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const manifest = JSON.parse(read('public/manifest.webmanifest'))
const html = read('index.html')

describe('STU-PWA', () => {
  it('manifest opens /app standalone on the brand cream', () => {
    expect(manifest.name).toBe('Oqupa')
    expect(manifest.start_url).toBe('/app')
    expect(manifest.display).toBe('standalone')
    expect(manifest.background_color).toBe('#FFF9F0')
    expect(manifest.theme_color).toBe('#FFF9F0')
  })
  it('has 192, 512 and maskable icons that exist', () => {
    const sizes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`)
    expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']))
    for (const i of manifest.icons) expect(existsSync(join(root, 'public', i.src))).toBe(true)
  })
  it('index.html links manifest, apple-touch-icon and cream theme-color', () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest">')
    expect(html).toMatch(/rel="apple-touch-icon" href="(\/[^"]+)"/)
    expect(existsSync(join(root, 'public', /rel="apple-touch-icon" href="\/([^"]+)"/.exec(html)![1]))).toBe(true)
    expect(html).toContain('<meta name="theme-color" content="#FFF9F0">')
    expect(html).toContain('apple-mobile-web-app-capable')
  })
  it('serves the manifest with its own content type', () => {
    const h = JSON.parse(read('firebase.json')).hosting.headers.find((x: { source: string }) => x.source === '/manifest.webmanifest')
    expect(h.headers).toContainEqual({ key: 'Content-Type', value: 'application/manifest+json' })
  })
  it('registers no service worker', () => {
    expect(existsSync(join(root, 'public', 'sw.js'))).toBe(false)
    const files = readdirSync(join(root, 'src'), { recursive: true }) as string[]
    for (const f of files.filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('__tests__')))
      expect(read(`src/${f}`)).not.toContain('serviceWorker.register')
  })
})
