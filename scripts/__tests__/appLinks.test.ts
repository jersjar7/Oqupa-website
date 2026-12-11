// LST-13 — one link scheme.
//
// The iPhone link file (AASA) and the Android link file (assetlinks.json) say
// which oqupa.com links open the app instead of the website. Only a listing
// share link, /property/{id}, may: email confirmation, invites, agency, asesor
// and owner-report links always open and finish on the website, and the app
// picks up the result the next time it opens.
//
// Android's paths live in the app's intent filter (pinned by the app repo's
// test/shared/native/app_link_claims_test.dart); assetlinks.json only names the
// app and the keys allowed to claim links.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { STAGING_WELL_KNOWN_DIR, copyStagingWellKnown } from '../wellKnownForMode'

const root = join(__dirname, '..', '..')
const readJson = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'))

const APP_ID = '79KW5HMNLY.com.oqupa.app'
const PACKAGE = 'com.oqupa.app'
// Play App Signing key + upload key (memory: reference_android_signing_identity).
const RELEASE_FINGERPRINTS = [
  '49:D6:21:1F:E7:BB:7C:54:BD:23:7D:39:5B:9E:79:69:DB:82:00:83:EE:54:50:A0:0F:87:59:41:27:E7:3E:AE',
  '9D:0B:24:EC:29:71:DB:06:30:93:61:3A:0F:15:3A:42:6C:48:BB:5A:52:F7:48:72:B0:44:FC:4C:85:21:2B:58',
]

type AssetLink = {
  relation: string[]
  target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] }
}

function expectOnlyOqupaApp(links: AssetLink[]) {
  expect(links).toHaveLength(1)
  const [link] = links
  expect(link.relation).toEqual(['delegate_permission/common.handle_all_urls'])
  expect(link.target.namespace).toBe('android_app')
  expect(link.target.package_name).toBe(PACKAGE)
}

describe('production AASA (iPhone link file)', () => {
  const aasa = readJson('public/.well-known/apple-app-site-association')

  it('claims /property/* for the Oqupa app and nothing else', () => {
    expect(Object.keys(aasa)).toEqual(['applinks'])
    expect(aasa.applinks.details).toEqual([{ appID: APP_ID, paths: ['/property/*'] }])
  })

  it('does not use the newer components form, which could widen the claim unseen', () => {
    for (const d of aasa.applinks.details) {
      expect(d.components).toBeUndefined()
      expect(d.appIDs).toBeUndefined()
    }
  })

  it('serves both hosts: there is no separate staging AASA', () => {
    expect(existsSync(join(root, STAGING_WELL_KNOWN_DIR, 'apple-app-site-association'))).toBe(false)
  })
})

describe('assetlinks.json (Android link file)', () => {
  it('production names only the Oqupa app and its two release keys', () => {
    const links: AssetLink[] = readJson('public/.well-known/assetlinks.json')
    expectOnlyOqupaApp(links)
    expect(links[0].target.sha256_cert_fingerprints).toEqual(RELEASE_FINGERPRINTS)
  })

  it('staging adds debug keys on top of the release keys, same app', () => {
    const links: AssetLink[] = readJson(join(STAGING_WELL_KNOWN_DIR, 'assetlinks.json'))
    expectOnlyOqupaApp(links)
    const prints = links[0].target.sha256_cert_fingerprints
    expect(prints.slice(0, RELEASE_FINGERPRINTS.length)).toEqual(RELEASE_FINGERPRINTS)
    expect(prints.length).toBeGreaterThan(RELEASE_FINGERPRINTS.length)
    for (const p of prints) expect(p).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
  })
})

describe('firebase.json hosting for links', () => {
  const hosting = readJson('firebase.json').hosting
  const rewrites: { source: string; function?: { functionId: string }; destination?: string }[] =
    hosting.rewrites
  const indexOf = (source: string) => rewrites.findIndex((r) => r.source === source)

  it('old and new /property/ links reach the server-rendered listing page', () => {
    const i = indexOf('/property/**')
    expect(i).toBeGreaterThanOrEqual(0)
    expect(rewrites[i].function?.functionId).toBe('renderListingMeta')
    expect(i).toBeLessThan(indexOf('/!(assets)'))
  })

  it('/descargar (printed flyer QR) still reaches the store redirect', () => {
    const i = indexOf('/descargar')
    expect(rewrites[i].function?.functionId).toBe('appDownloadRedirect')
  })

  it('no redirect touches /property or /.well-known', () => {
    for (const r of hosting.redirects as { source: string }[]) {
      expect(r.source).not.toMatch(/property|well-known/)
    }
  })

  it('serves the AASA as JSON', () => {
    const rule = (hosting.headers as { source: string; headers: { key: string; value: string }[] }[]).find(
      (h) => h.source === '/.well-known/apple-app-site-association',
    )
    expect(rule?.headers).toContainEqual({ key: 'Content-Type', value: 'application/json' })
  })
})

describe('staging build swaps in the staging link files', () => {
  let dir: string
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  function fakeBuild() {
    dir = mkdtempSync(join(tmpdir(), 'wellknown-'))
    const dist = join(dir, 'dist')
    mkdirSync(join(dist, '.well-known'), { recursive: true })
    writeFileSync(join(dist, '.well-known', 'assetlinks.json'), '"production"')
    const staging = join(dir, 'staging')
    mkdirSync(staging)
    writeFileSync(join(staging, 'assetlinks.json'), '"staging"')
    return { dist, staging }
  }

  it('copies over the production file in staging mode', () => {
    const { dist, staging } = fakeBuild()
    copyStagingWellKnown({ mode: 'staging', outDir: dist, stagingDir: staging })
    expect(readFileSync(join(dist, '.well-known', 'assetlinks.json'), 'utf8')).toBe('"staging"')
  })

  it('leaves the production file alone in every other mode', () => {
    const { dist, staging } = fakeBuild()
    for (const mode of ['production', 'development']) {
      copyStagingWellKnown({ mode, outDir: dist, stagingDir: staging })
    }
    expect(readFileSync(join(dist, '.well-known', 'assetlinks.json'), 'utf8')).toBe('"production"')
  })
})
