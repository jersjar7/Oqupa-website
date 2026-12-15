// @vitest-environment jsdom
// The cookie choice (Jerson, 2026-12-07): the Meta script
// (connect.facebook.net) is never requested before "Aceptar" or after
// "Rechazar"; switching to "Rechazar" stops sending at once; a team account
// never loads it, even after "Aceptar".
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'

type AnyWin = Record<string, unknown>
let insertBefore: ReturnType<typeof vi.fn>

async function pageLoad() {
  vi.resetModules()
  vi.stubEnv('MODE', 'production')
  const suppression = await import('../analyticsSuppression')
  const meta = await import('../metaPixel')
  return { suppression, meta }
}

/** The script URLs the loader tried to add to the page. */
function requestedScripts(): string[] {
  return insertBefore.mock.calls.map((c) => (c[0] as HTMLScriptElement).src)
}

beforeEach(() => {
  localStorage.clear()
  insertBefore = vi.fn()
  const fakeScript = document.createElement('script')
  Object.defineProperty(fakeScript, 'parentNode', { value: { insertBefore }, configurable: true })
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

describe('before a choice', () => {
  it('does not request the script, even once sign-in is known', async () => {
    const { suppression, meta } = await pageLoad()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount(null)
    meta.trackMeta('ViewContent')
    expect(requestedScripts()).toEqual([])
    expect((window as unknown as AnyWin).fbq).toBeUndefined()
  })
})

describe('after "Aceptar"', () => {
  it('requests the script and reports the current page view, then sends events', async () => {
    const { suppression, meta } = await pageLoad()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    expect(requestedScripts()).toEqual(['https://connect.facebook.net/en_US/fbevents.js'])
    const fbq = (window as unknown as AnyWin).fbq as { queue: unknown[][] }
    const queued = fbq.queue.map((args) => Array.from(args as ArrayLike<unknown>))
    expect(queued).toContainEqual(['track', 'PageView'])

    meta.trackMeta('ViewContent', { content_ids: ['L1'] })
    const after = fbq.queue.map((args) => Array.from(args as ArrayLike<unknown>))
    expect(after).toContainEqual(['track', 'ViewContent', { content_ids: ['L1'] }])
  })

  it('drops events fired before the choice — only the page view follows "Aceptar"', async () => {
    const { suppression, meta } = await pageLoad()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount(null)
    meta.trackMeta('ViewContent', { content_ids: ['before'] })
    suppression.setCookieConsent('accepted')
    const fbq = (window as unknown as AnyWin).fbq as { queue: unknown[][] }
    const queued = fbq.queue.map((args) => Array.from(args as ArrayLike<unknown>))
    expect(queued.filter((a) => a[1] === 'ViewContent')).toEqual([])
  })

  it('a team account never loads it, even after "Aceptar"', async () => {
    const { suppression, meta } = await pageLoad()
    meta.initMetaPixel()
    suppression.setCookieConsent('accepted')
    suppression.applyAnalyticsAccount('admin@oqupa.com')
    expect(requestedScripts()).toEqual([])
  })
})

describe('"Rechazar"', () => {
  it('requests nothing', async () => {
    const { suppression, meta } = await pageLoad()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('rejected')
    meta.trackMeta('ViewContent')
    expect(requestedScripts()).toEqual([])
    expect((window as unknown as AnyWin).fbq).toBeUndefined()
  })

  it('switching from accepted revokes consent and stops sending at once', async () => {
    const { suppression, meta } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    const fbq = vi.fn()
    vi.stubGlobal('fbq', fbq)
    meta.initMetaPixel() // fbq already present → loader keeps it

    suppression.setCookieConsent('rejected')
    expect(fbq).toHaveBeenCalledWith('consent', 'revoke')
    fbq.mockClear()
    meta.trackMeta('ViewContent')
    meta.trackMetaCustom('ListingPublished')
    expect(fbq).not.toHaveBeenCalled()
  })

  it('the next page load after switching requests nothing', async () => {
    let page = await pageLoad()
    page.suppression.setCookieConsent('accepted')
    page.suppression.setCookieConsent('rejected')
    page = await pageLoad()
    page.meta.initMetaPixel()
    page.suppression.applyAnalyticsAccount(null)
    expect(requestedScripts()).toEqual([])
  })
})

describe('Elegir cookies (DISC-13)', () => {
  it('Medición only: the Meta script is never requested', async () => {
    const { suppression, meta } = await pageLoad()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookiePurposes({ measurement: true, ads: false })
    meta.trackMeta('ViewContent')
    expect(requestedScripts()).toEqual([])
    expect((window as unknown as AnyWin).fbq).toBeUndefined()
  })

  it('Anuncios only: the Meta script loads', async () => {
    const { suppression, meta } = await pageLoad()
    meta.initMetaPixel()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookiePurposes({ measurement: false, ads: true })
    expect(requestedScripts()).toEqual(['https://connect.facebook.net/en_US/fbevents.js'])
  })
})
