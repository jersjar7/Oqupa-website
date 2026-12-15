// @vitest-environment jsdom
// DISC-13 — "Elegir cookies": the choice has two purposes. Medición is
// Google Analytics, Anuncios is the Meta pixel; each loads and sends only when
// its own purpose is on, and turning one off removes only its cookies.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const KEY = 'oqupa:cookie-consent'

async function pageLoad() {
  vi.resetModules()
  return import('../analyticsSuppression')
}

function clearAllCookies() {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]?.trim()
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  }
}

beforeEach(() => {
  localStorage.clear()
  clearAllCookies()
})

describe('a choice per purpose', () => {
  it('before a choice: both purposes off, nothing sent for either', async () => {
    const m = await pageLoad()
    m.applyAnalyticsAccount(null)
    expect(m.getCookiePurposes()).toBeNull()
    const ga = vi.fn()
    const meta = vi.fn()
    m.whenAnalyticsAllowed(ga, 'measurement')
    m.whenAnalyticsAllowed(meta, 'ads')
    expect(ga).not.toHaveBeenCalled()
    expect(meta).not.toHaveBeenCalled()
  })

  it('measurement only: Google Analytics sends, Meta does not, a sender needing both does not', async () => {
    const m = await pageLoad()
    m.applyAnalyticsAccount(null)
    m.setCookiePurposes({ measurement: true, ads: false })
    expect(m.getCookieConsent()).toBe('custom')
    expect(m.isAnalyticsAllowed('measurement')).toBe(true)
    expect(m.isAnalyticsAllowed('ads')).toBe(false)
    expect(m.isAnalyticsAllowed()).toBe(false)
    const ga = vi.fn()
    const meta = vi.fn()
    m.whenAnalyticsAllowed(ga, 'measurement')
    m.whenAnalyticsAllowed(meta, 'ads')
    expect(ga).toHaveBeenCalledTimes(1)
    expect(meta).not.toHaveBeenCalled()
  })

  it('ads only: the reverse', async () => {
    const m = await pageLoad()
    m.applyAnalyticsAccount(null)
    m.setCookiePurposes({ measurement: false, ads: true })
    expect(m.isAnalyticsAllowed('measurement')).toBe(false)
    expect(m.isAnalyticsAllowed('ads')).toBe(true)
  })

  it('events held while sign-in is unknown follow their own purpose', async () => {
    const m = await pageLoad()
    m.setCookiePurposes({ measurement: true, ads: false })
    const ga = vi.fn()
    const meta = vi.fn()
    m.whenAnalyticsAllowed(ga, 'measurement')
    m.whenAnalyticsAllowed(meta, 'ads')
    m.applyAnalyticsAccount(null)
    expect(ga).toHaveBeenCalledTimes(1)
    expect(meta).not.toHaveBeenCalled()
  })

  it('a team account still sends nothing, whatever the purposes', async () => {
    const m = await pageLoad()
    m.setCookiePurposes({ measurement: true, ads: true })
    m.applyAnalyticsAccount('admin@oqupa.com')
    expect(m.isAnalyticsAllowed('measurement')).toBe(false)
    expect(m.isAnalyticsAllowed('ads')).toBe(false)
  })

  it('listeners hear only their own purpose', async () => {
    const m = await pageLoad()
    m.applyAnalyticsAccount(null)
    const ga = vi.fn()
    const meta = vi.fn()
    m.onAnalyticsSuppressionChange(ga, 'measurement')
    m.onAnalyticsSuppressionChange(meta, 'ads')
    m.setCookiePurposes({ measurement: true, ads: false })
    expect(ga).toHaveBeenLastCalledWith(false)
    expect(meta).not.toHaveBeenCalled()
    m.setCookiePurposes({ measurement: false, ads: true })
    expect(ga).toHaveBeenLastCalledWith(true)
    expect(meta).toHaveBeenLastCalledWith(false)
  })

  it('the mix is stored and survives a page load', async () => {
    const m = await pageLoad()
    m.setCookiePurposes({ measurement: true, ads: false })
    const stored = JSON.parse(localStorage.getItem(KEY)!)
    expect(stored).toMatchObject({ v: 1, choice: 'custom', measurement: true, ads: false })
    const next = await pageLoad()
    expect(next.getCookiePurposes()).toEqual({ measurement: true, ads: false })
    expect(next.getCookieConsent()).toBe('custom')
  })

  it('both on or both off is stored as the live banner stores Aceptar / Rechazar', async () => {
    const m = await pageLoad()
    m.setCookiePurposes({ measurement: true, ads: true })
    expect(JSON.parse(localStorage.getItem(KEY)!).choice).toBe('accepted')
    m.setCookiePurposes({ measurement: false, ads: false })
    expect(JSON.parse(localStorage.getItem(KEY)!).choice).toBe('rejected')
  })

  it('a choice made with the live banner still counts: Aceptar means both purposes', async () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, choice: 'accepted', at: 'x' }))
    expect((await pageLoad()).getCookiePurposes()).toEqual({ measurement: true, ads: true })
    localStorage.setItem(KEY, JSON.stringify({ v: 1, choice: 'rejected', at: 'x' }))
    expect((await pageLoad()).getCookiePurposes()).toEqual({ measurement: false, ads: false })
  })

  it('a broken mix counts as no choice, so the banner asks again', async () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, choice: 'custom', measurement: 'yes' }))
    expect((await pageLoad()).getCookieConsent()).toBeNull()
  })

  it('turning Anuncios off removes Meta cookies and keeps Google ones', async () => {
    const m = await pageLoad()
    m.setCookiePurposes({ measurement: true, ads: true })
    document.cookie = '_fbp=fb.1.2; path=/'
    document.cookie = '_ga=GA1.1; path=/'
    m.setCookiePurposes({ measurement: true, ads: false })
    expect(document.cookie).not.toMatch(/_fbp=/)
    expect(document.cookie).toMatch(/_ga=/)
  })

  it('turning Medición off removes Google cookies and keeps Meta ones', async () => {
    const m = await pageLoad()
    m.setCookiePurposes({ measurement: true, ads: true })
    document.cookie = '_fbp=fb.1.2; path=/'
    document.cookie = '_ga=GA1.1; path=/'
    m.setCookiePurposes({ measurement: false, ads: true })
    expect(document.cookie).toMatch(/_fbp=/)
    expect(document.cookie).not.toMatch(/_ga=/)
  })

  it('tells the banner when the mix changes, and only then', async () => {
    const m = await pageLoad()
    const listener = vi.fn()
    m.onCookieConsentChange(listener)
    m.setCookiePurposes({ measurement: true, ads: false })
    m.setCookiePurposes({ measurement: true, ads: false })
    m.setCookiePurposes({ measurement: true, ads: true })
    expect(listener.mock.calls).toEqual([['custom'], ['accepted']])
  })
})
