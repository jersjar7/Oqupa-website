// @vitest-environment jsdom
// Team accounts never count in analytics (ADR-050, Jerson 2026-11-02).
// The Meta pixel: not loaded for a team account, silenced if one signs in
// after it loaded, and back on after sign-out. Every case here starts from a
// visitor who chose "Aceptar" — without it nothing loads at all
// (metaPixel.consent.test.ts).
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'

type AnyWin = Record<string, unknown>

async function load() {
  vi.resetModules()
  vi.stubEnv('MODE', 'production')
  const suppression = await import('../analyticsSuppression')
  suppression.setCookieConsent('accepted')
  const meta = await import('../metaPixel')
  return { suppression, meta }
}

beforeEach(() => {
  localStorage.clear()
  // Keep the loader from inserting a real <script> tag.
  const fakeScript = document.createElement('script')
  Object.defineProperty(fakeScript, 'parentNode', { value: { insertBefore: vi.fn() }, configurable: true })
  vi.spyOn(document, 'getElementsByTagName').mockReturnValue(
    [fakeScript] as unknown as HTMLCollectionOf<HTMLScriptElement>,
  )
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  const w = window as unknown as AnyWin
  delete w.fbq
  delete w._fbq
})

describe('page load, before sign-in is known', () => {
  it('waits: the pixel does not load (so no first PageView) until sign-in is known', async () => {
    const { meta } = await load()
    meta.initMetaPixel()
    expect((window as unknown as AnyWin).fbq).toBeUndefined()
  })

  it('loads once a guest or non-team account is known', async () => {
    const { suppression, meta } = await load()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount('vecino@gmail.com')
    expect((window as unknown as AnyWin).fbq).toBeDefined()
  })

  it('never loads it when a team account is signed in', async () => {
    const { suppression, meta } = await load()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount('admin@oqupa.com')
    expect((window as unknown as AnyWin).fbq).toBeUndefined()
  })

  it('a browser remembered as a team one does not load it at all', async () => {
    localStorage.setItem('oqupa:analytics-team-account', '1')
    const { meta } = await load()
    meta.initMetaPixel()
    expect((window as unknown as AnyWin).fbq).toBeUndefined()
  })

  it('a team account signing out loads it for the next person', async () => {
    const { suppression, meta } = await load()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount('admin@oqupa.com')
    suppression.applyAnalyticsAccount(null)
    expect((window as unknown as AnyWin).fbq).toBeDefined()
  })
})

describe('a team account signs in after the pixel loaded', () => {
  it('Meta: consent is revoked, events are dropped; sign-out grants it back', async () => {
    const { suppression, meta } = await load()
    suppression.applyAnalyticsAccount(null)
    const fbq = vi.fn()
    vi.stubGlobal('fbq', fbq)
    meta.initMetaPixel() // fbq already present → loader keeps it

    suppression.applyAnalyticsAccount('sarahwalkerdev@gmail.com')
    expect(fbq).toHaveBeenCalledWith('consent', 'revoke')
    fbq.mockClear()
    meta.trackMeta('ViewContent', { content_ids: ['L1'] })
    meta.trackMetaCustom('ListingPublished')
    expect(fbq).not.toHaveBeenCalled()

    suppression.applyAnalyticsAccount(null)
    expect(fbq).toHaveBeenCalledWith('consent', 'grant')
    meta.trackMeta('ViewContent')
    expect(fbq).toHaveBeenCalledWith('track', 'ViewContent', undefined)
  })
})
