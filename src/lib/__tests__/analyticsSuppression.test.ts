// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Team accounts never count in analytics (ADR-050, Jerson 2026-11-02).
// The switch every sender goes through. It also carries the cookie choice
// (Jerson, 2026-12-07): nothing is sent without "Aceptar".

const FLAG = 'oqupa:analytics-team-account'

/**
 * A fresh page load from a visitor who chose "Aceptar" — the team rule is
 * what most of this file tests. The consent half is at the bottom.
 */
async function freshModule() {
  vi.resetModules()
  const m = await import('../analyticsSuppression')
  m.setCookieConsent('accepted')
  return m
}

/** A fresh page load that keeps whatever choice is stored (or none). */
async function pageLoad() {
  vi.resetModules()
  return import('../analyticsSuppression')
}

beforeEach(() => {
  localStorage.clear()
})

describe('before sign-in state is known', () => {
  it('holds events, then sends them once a non-team (or no) account is known', async () => {
    const m = await freshModule()
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).not.toHaveBeenCalled()
    m.applyAnalyticsAccount(null)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('drops held events when a team account turns out to be signed in', async () => {
    const m = await freshModule()
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    m.applyAnalyticsAccount('admin@oqupa.com')
    expect(send).not.toHaveBeenCalled()
    // and nothing later re-sends them
    m.applyAnalyticsAccount(null)
    expect(send).not.toHaveBeenCalled()
  })

  it('does not hold more than a bounded number of events', async () => {
    const m = await freshModule()
    const send = vi.fn()
    for (let i = 0; i < 1000; i++) m.whenAnalyticsAllowed(send)
    m.applyAnalyticsAccount(null)
    expect(send.mock.calls.length).toBeLessThanOrEqual(m.__testing.MAX_HELD)
    expect(send.mock.calls.length).toBeGreaterThan(0)
  })
})

describe('team account signed in', () => {
  it('drops every event and reports suppressed, matching the email case-insensitively', async () => {
    const m = await freshModule()
    m.applyAnalyticsAccount('JersonDevs@Gmail.com')
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).not.toHaveBeenCalled()
    expect(m.isAnalyticsSuppressed()).toBe(true)
  })

  it('signing out re-enables sending for the next person', async () => {
    const m = await freshModule()
    m.applyAnalyticsAccount('sarahwalkerdev@gmail.com')
    m.applyAnalyticsAccount(null)
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).toHaveBeenCalledTimes(1)
    expect(m.isAnalyticsSuppressed()).toBe(false)
  })

  it('a non-team account sends normally', async () => {
    const m = await freshModule()
    m.applyAnalyticsAccount('vecino@gmail.com')
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).toHaveBeenCalledTimes(1)
  })
})

describe('listeners', () => {
  it('are told when suppression turns on and off, not on repeats', async () => {
    const m = await freshModule()
    const listener = vi.fn()
    m.onAnalyticsSuppressionChange(listener)
    m.applyAnalyticsAccount(null)
    expect(listener).toHaveBeenLastCalledWith(false)
    m.applyAnalyticsAccount('admin@oqupa.com')
    expect(listener).toHaveBeenLastCalledWith(true)
    const calls = listener.mock.calls.length
    m.applyAnalyticsAccount('bbarba@oqupa.com')
    expect(listener.mock.calls.length).toBe(calls)
    m.applyAnalyticsAccount(null)
    expect(listener).toHaveBeenLastCalledWith(false)
  })

  it('can unsubscribe', async () => {
    const m = await freshModule()
    const listener = vi.fn()
    const off = m.onAnalyticsSuppressionChange(listener)
    off()
    m.applyAnalyticsAccount('admin@oqupa.com')
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('the browser remembers a team account between visits', () => {
  it('a team sign-in is remembered, so the next page load is suppressed from the start', async () => {
    let m = await freshModule()
    m.applyAnalyticsAccount('admin@oqupa.com')
    expect(localStorage.getItem(FLAG)).toBe('1')

    m = await freshModule()
    expect(m.isAnalyticsSuppressed()).toBe(true)
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).not.toHaveBeenCalled()
  })

  it('signing out forgets it', async () => {
    let m = await freshModule()
    m.applyAnalyticsAccount('admin@oqupa.com')
    m.applyAnalyticsAccount(null)
    expect(localStorage.getItem(FLAG)).toBeNull()
    m = await freshModule()
    expect(m.isAnalyticsSuppressed()).toBe(false)
  })

  it('works when storage is unavailable', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const m = await freshModule()
    expect(() => m.applyAnalyticsAccount('admin@oqupa.com')).not.toThrow()
    expect(m.isAnalyticsSuppressed()).toBe(true)
    get.mockRestore()
    set.mockRestore()
  })
})

describe('a failing sender', () => {
  it('never breaks the others', async () => {
    const m = await freshModule()
    const bad = vi.fn(() => {
      throw new Error('boom')
    })
    const good = vi.fn()
    m.whenAnalyticsAllowed(bad)
    m.whenAnalyticsAllowed(good)
    expect(() => m.applyAnalyticsAccount(null)).not.toThrow()
    expect(good).toHaveBeenCalled()
  })
})

describe('the cookie choice (Jerson, 2026-12-07)', () => {
  const KEY = 'oqupa:cookie-consent'

  it('before a choice: drops events — never queues them — even for a guest', async () => {
    const m = await pageLoad()
    expect(m.getCookieConsent()).toBeNull()
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    m.applyAnalyticsAccount(null)
    expect(send).not.toHaveBeenCalled()
    expect(m.isAnalyticsAllowed()).toBe(false)
    m.setCookieConsent('accepted')
    expect(send).not.toHaveBeenCalled()
  })

  it('"Aceptar" + a guest: sending starts and listeners hear it', async () => {
    const m = await pageLoad()
    m.applyAnalyticsAccount(null)
    const listener = vi.fn()
    m.onAnalyticsSuppressionChange(listener)
    m.setCookieConsent('accepted')
    expect(listener).toHaveBeenLastCalledWith(false)
    expect(m.isAnalyticsAllowed()).toBe(true)
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('"Rechazar": nothing is sent, and sign-in being known changes nothing', async () => {
    const m = await pageLoad()
    m.setCookieConsent('rejected')
    m.applyAnalyticsAccount(null)
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).not.toHaveBeenCalled()
    expect(m.isAnalyticsAllowed()).toBe(false)
  })

  it('switching from accepted to rejected stops sending at once and tells listeners', async () => {
    const m = await pageLoad()
    m.applyAnalyticsAccount(null)
    m.setCookieConsent('accepted')
    const listener = vi.fn()
    m.onAnalyticsSuppressionChange(listener)
    m.setCookieConsent('rejected')
    expect(listener).toHaveBeenLastCalledWith(true)
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).not.toHaveBeenCalled()
  })

  it('a rejection drops events held while sign-in was unknown', async () => {
    const m = await pageLoad()
    m.setCookieConsent('accepted')
    const send = vi.fn()
    m.whenAnalyticsAllowed(send) // held: sign-in unknown
    m.setCookieConsent('rejected')
    m.setCookieConsent('accepted')
    m.applyAnalyticsAccount(null)
    expect(send).not.toHaveBeenCalled()
  })

  it('a team account never sends, even after "Aceptar"', async () => {
    const m = await pageLoad()
    m.setCookieConsent('accepted')
    m.applyAnalyticsAccount('admin@oqupa.com')
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(send).not.toHaveBeenCalled()
    expect(m.isAnalyticsAllowed()).toBe(false)
  })

  it('is stored as { v: 1, choice, at } and read back on the next page load', async () => {
    let m = await pageLoad()
    m.setCookieConsent('rejected')
    const stored = JSON.parse(localStorage.getItem(KEY)!)
    expect(stored.v).toBe(1)
    expect(stored.choice).toBe('rejected')
    expect(new Date(stored.at).toISOString()).toBe(stored.at)
    m = await pageLoad()
    expect(m.getCookieConsent()).toBe('rejected')
  })

  it('asks again when the stored version differs, or the value is unreadable', async () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 0, choice: 'accepted', at: '2026-01-01T00:00:00.000Z' }))
    expect((await pageLoad()).getCookieConsent()).toBeNull()
    localStorage.setItem(KEY, JSON.stringify({ v: 1, choice: 'maybe' }))
    expect((await pageLoad()).getCookieConsent()).toBeNull()
    localStorage.setItem(KEY, '{not json')
    expect((await pageLoad()).getCookieConsent()).toBeNull()
  })

  it('tells consent listeners about a change, not about a repeat', async () => {
    const m = await pageLoad()
    const listener = vi.fn()
    const off = m.onCookieConsentChange(listener)
    m.setCookieConsent('accepted')
    m.setCookieConsent('accepted')
    m.setCookieConsent('rejected')
    expect(listener.mock.calls).toEqual([['accepted'], ['rejected']])
    off()
    m.setCookieConsent('accepted')
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('with storage blocked, the choice still applies for this page', async () => {
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const m = await pageLoad()
    expect(() => m.setCookieConsent('accepted')).not.toThrow()
    m.applyAnalyticsAccount(null)
    expect(m.isAnalyticsAllowed()).toBe(true)
    set.mockRestore()
  })
})

describe('"Rechazar" clears the measurement cookies', () => {
  it('removes Meta and Google Analytics cookies and leaves others alone', async () => {
    document.cookie = '_fbp=fb.1.123; path=/'
    document.cookie = '_ga=GA1.1.123; path=/'
    document.cookie = '_ga_ABC123=GS1.1; path=/'
    document.cookie = 'oqupa_other=keep; path=/'
    const m = await pageLoad()
    m.setCookieConsent('rejected')
    expect(document.cookie).not.toMatch(/_fbp|_ga/)
    expect(document.cookie).toMatch(/oqupa_other=keep/)
  })
})

describe('an owner report page never reaches Google or Meta (NEG-05)', () => {
  // Its address is the report's key (spec 04 §4.1); GA and Meta record the page address.
  it('a page load on /informe/<id> sends nothing, even with "Aceptar" and no team account', async () => {
    window.history.replaceState(null, '', '/informe/abcdefghijklmnopqrstuv')
    const m = await freshModule()
    m.applyAnalyticsAccount(null)
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    expect(m.isAnalyticsAllowed()).toBe(false)
    expect(send).not.toHaveBeenCalled()
    window.history.replaceState(null, '', '/')
  })

  it('stops the senders once a report was on screen, for the rest of the page load', async () => {
    window.history.replaceState(null, '', '/')
    const m = await freshModule()
    m.applyAnalyticsAccount(null)
    const listener = vi.fn()
    m.onAnalyticsSuppressionChange(listener)
    m.setPrivatePage(true)
    expect(m.isAnalyticsAllowed()).toBe(false)
    expect(listener).toHaveBeenLastCalledWith(true)
    const send = vi.fn()
    m.whenAnalyticsAllowed(send)
    // Leaving the report in the same page load does not start them again:
    // Back would put the report's address in the bar before React re-renders.
    m.setPrivatePage(false)
    expect(m.isAnalyticsAllowed()).toBe(false)
    m.whenAnalyticsAllowed(send)
    expect(send).not.toHaveBeenCalled()
  })
})
