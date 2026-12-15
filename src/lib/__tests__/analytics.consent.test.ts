// @vitest-environment jsdom
// The cookie choice (Jerson, 2026-12-07). Google Analytics is never loaded or
// initialised before "Aceptar", events from before the choice are dropped
// (not queued), "Rechazar" loads nothing, and switching to "Rechazar" stops
// sending at once.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { getAnalyticsMock, logEventMock, setUserPropertiesMock, setCollectionMock, trackMetaMock } =
  vi.hoisted(() => ({
    getAnalyticsMock: vi.fn(() => ({ __analytics: true })),
    logEventMock: vi.fn(),
    setUserPropertiesMock: vi.fn(),
    setCollectionMock: vi.fn(),
    trackMetaMock: vi.fn(),
  }))

vi.mock('@/lib/firebase', () => ({ firebaseApp: { __app: true } }))
vi.mock('firebase/analytics', () => ({
  getAnalytics: (...a: unknown[]) => getAnalyticsMock(...(a as [])),
  logEvent: (...a: unknown[]) => logEventMock(...a),
  setUserProperties: (...a: unknown[]) => setUserPropertiesMock(...a),
  setAnalyticsCollectionEnabled: (...a: unknown[]) => setCollectionMock(...a),
}))
vi.mock('@/lib/metaPixel', () => ({
  trackMeta: (...a: unknown[]) => trackMetaMock(...a),
  trackMetaCustom: vi.fn(),
}))

/** A fresh page load: both modules re-read localStorage. */
async function pageLoad() {
  vi.resetModules()
  const suppression = await import('../analyticsSuppression')
  const { AnalyticsLogger } = await import('../analytics')
  return { suppression, AnalyticsLogger }
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('before a choice', () => {
  it('never initialises Google Analytics and sends nothing, even for a guest', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    AnalyticsLogger.pageView('Home')
    AnalyticsLogger.listingViewed('L1', 'Piura')
    AnalyticsLogger.setUserProperties({ userSegment: 'owner' })
    expect(getAnalyticsMock).not.toHaveBeenCalled()
    expect(logEventMock).not.toHaveBeenCalled()
    expect(setUserPropertiesMock).not.toHaveBeenCalled()
    expect(trackMetaMock).not.toHaveBeenCalled()
  })
})

describe('after "Aceptar"', () => {
  it('initialises Google Analytics once and sends events', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    expect(getAnalyticsMock).toHaveBeenCalledTimes(1)
    AnalyticsLogger.pageView('Home')
    AnalyticsLogger.listingViewed('L1', 'Piura')
    expect(logEventMock).toHaveBeenCalledWith({ __analytics: true }, 'page_view', { page_title: 'Home' })
    expect(trackMetaMock).toHaveBeenCalledWith('ViewContent', expect.anything())
    expect(getAnalyticsMock).toHaveBeenCalledTimes(1)
  })

  it('drops the events fired before the choice instead of sending them late', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    AnalyticsLogger.listingViewed('L-before', 'Piura')
    suppression.setCookieConsent('accepted')
    expect(logEventMock).not.toHaveBeenCalled()
    expect(trackMetaMock).not.toHaveBeenCalled()
  })

  it('waits for sign-in to be known before initialising (team rule still applies)', async () => {
    const { suppression } = await pageLoad()
    suppression.setCookieConsent('accepted')
    expect(getAnalyticsMock).not.toHaveBeenCalled()
    suppression.applyAnalyticsAccount('vecina@gmail.com')
    expect(getAnalyticsMock).toHaveBeenCalledTimes(1)
  })

  it('a team account never initialises it, even after "Aceptar"', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.setCookieConsent('accepted')
    suppression.applyAnalyticsAccount('admin@oqupa.com')
    AnalyticsLogger.pageView('Home')
    expect(getAnalyticsMock).not.toHaveBeenCalled()
    expect(logEventMock).not.toHaveBeenCalled()
  })

  it('the next page load starts Google Analytics without asking again', async () => {
    let page = await pageLoad()
    page.suppression.setCookieConsent('accepted')
    page = await pageLoad()
    expect(page.suppression.getCookieConsent()).toBe('accepted')
    page.suppression.applyAnalyticsAccount(null)
    expect(getAnalyticsMock).toHaveBeenCalledTimes(1)
  })
})

describe('"Rechazar"', () => {
  it('loads nothing and sends nothing', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('rejected')
    AnalyticsLogger.pageView('Home')
    AnalyticsLogger.contactRevealed('L1')
    expect(getAnalyticsMock).not.toHaveBeenCalled()
    expect(logEventMock).not.toHaveBeenCalled()
    expect(trackMetaMock).not.toHaveBeenCalled()
  })

  it('switching from accepted stops sending at once and turns collection off', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    suppression.setCookieConsent('rejected')
    expect(setCollectionMock).toHaveBeenLastCalledWith({ __analytics: true }, false)
    logEventMock.mockClear()
    AnalyticsLogger.pageView('Home')
    AnalyticsLogger.listingViewed('L1')
    expect(logEventMock).not.toHaveBeenCalled()
    expect(trackMetaMock).not.toHaveBeenCalled()
  })

  it('after switching, the next page load initialises nothing', async () => {
    let page = await pageLoad()
    page.suppression.setCookieConsent('accepted')
    page.suppression.setCookieConsent('rejected')
    getAnalyticsMock.mockClear()
    page = await pageLoad()
    page.suppression.applyAnalyticsAccount(null)
    page.AnalyticsLogger.pageView('Home')
    expect(getAnalyticsMock).not.toHaveBeenCalled()
    expect(logEventMock).not.toHaveBeenCalled()
  })
})

describe('Elegir cookies (DISC-13)', () => {
  it('Medición only: Google Analytics starts and sends; nothing goes to Meta', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookiePurposes({ measurement: true, ads: false })
    expect(getAnalyticsMock).toHaveBeenCalledTimes(1)
    AnalyticsLogger.listingViewed('L1', 'Piura')
    expect(logEventMock).toHaveBeenCalled()
    expect(trackMetaMock).not.toHaveBeenCalled()
  })

  it('Anuncios only: Google Analytics never starts; Meta events go out', async () => {
    const { suppression, AnalyticsLogger } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookiePurposes({ measurement: false, ads: true })
    AnalyticsLogger.pageView('Home')
    AnalyticsLogger.listingViewed('L1', 'Piura')
    expect(getAnalyticsMock).not.toHaveBeenCalled()
    expect(logEventMock).not.toHaveBeenCalled()
    expect(trackMetaMock).toHaveBeenCalledWith('ViewContent', expect.anything())
  })

  it('turning Medición off later stops Google Analytics collection at once', async () => {
    const { suppression } = await pageLoad()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookiePurposes({ measurement: true, ads: true })
    suppression.setCookiePurposes({ measurement: false, ads: true })
    expect(setCollectionMock).toHaveBeenLastCalledWith({ __analytics: true }, false)
  })
})
