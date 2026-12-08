// @vitest-environment jsdom
// Metricool goes through the cookie choice (2026-12-07): its script
// (tracker.metricool.com) is never requested before "Aceptar" or after
// "Rechazar", it counts the page once after "Aceptar", it never sends again
// after a switch to "Rechazar", and a team account never loads it.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'

type AnyWin = Record<string, unknown>
const SCRIPT = 'https://tracker.metricool.com/resources/be.js'

async function pageLoad(mode = 'production') {
  vi.resetModules()
  vi.stubEnv('MODE', mode)
  const suppression = await import('../analyticsSuppression')
  const metricool = await import('../metricool')
  return { suppression, metricool }
}

function metricoolScripts(): HTMLScriptElement[] {
  return [...document.querySelectorAll('script')].filter((s) => s.src === SCRIPT)
}

/** Pretend be.js arrived: define beTracker as the real file does, then fire onload. */
function deliverScript(t = vi.fn()) {
  const script = metricoolScripts()[0]!
  ;(window as unknown as AnyWin).beTracker = { t }
  script.onload?.(new Event('load'))
  return t
}

beforeEach(() => {
  localStorage.clear()
  document.head.innerHTML = ''
})

afterEach(() => {
  vi.unstubAllEnvs()
  delete (window as unknown as AnyWin).beTracker
})

describe('before a choice', () => {
  it('does not request the script, even once sign-in is known', async () => {
    const { suppression, metricool } = await pageLoad()
    metricool.initMetricool()
    suppression.applyAnalyticsAccount(null)
    expect(metricoolScripts()).toHaveLength(0)
  })
})

describe('after "Aceptar"', () => {
  it('requests the script and counts the current page once, with the site hash', async () => {
    const { suppression, metricool } = await pageLoad()
    metricool.initMetricool()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    expect(metricoolScripts()).toHaveLength(1)
    const t = deliverScript()
    expect(t).toHaveBeenCalledTimes(1)
    expect(t).toHaveBeenCalledWith({ hash: metricool.__testing.SITE_HASH })
  })

  it('loads straight away on a later visit that already accepted', async () => {
    let page = await pageLoad()
    page.suppression.setCookieConsent('accepted')
    page = await pageLoad()
    page.metricool.initMetricool()
    page.suppression.applyAnalyticsAccount('vecina@gmail.com')
    expect(metricoolScripts()).toHaveLength(1)
  })

  it('a team account never loads it, even after "Aceptar"', async () => {
    const { suppression, metricool } = await pageLoad()
    metricool.initMetricool()
    suppression.setCookieConsent('accepted')
    suppression.applyAnalyticsAccount('admin@oqupa.com')
    expect(metricoolScripts()).toHaveLength(0)
  })

  it('outside production it never loads (staging and local development)', async () => {
    const { suppression, metricool } = await pageLoad('staging')
    metricool.initMetricool()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    expect(metricoolScripts()).toHaveLength(0)
  })
})

describe('"Rechazar"', () => {
  it('requests nothing', async () => {
    const { suppression, metricool } = await pageLoad()
    metricool.initMetricool()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('rejected')
    expect(metricoolScripts()).toHaveLength(0)
  })

  it('switching from accepted makes the loaded tracker unable to send again', async () => {
    const { suppression, metricool } = await pageLoad()
    metricool.initMetricool()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    const t = deliverScript()
    suppression.setCookieConsent('rejected')
    const tracker = (window as unknown as { beTracker: { t: (p?: unknown) => void } }).beTracker
    tracker.t({ hash: 'x' })
    expect(t).toHaveBeenCalledTimes(1)
  })

  it('choosing "Rechazar" while the script is still loading: it never counts the page', async () => {
    const { suppression, metricool } = await pageLoad()
    metricool.initMetricool()
    suppression.applyAnalyticsAccount(null)
    suppression.setCookieConsent('accepted')
    suppression.setCookieConsent('rejected')
    const t = deliverScript()
    expect(t).not.toHaveBeenCalled()
  })

  it('the next page load after switching requests nothing', async () => {
    let page = await pageLoad()
    page.suppression.setCookieConsent('accepted')
    page.suppression.setCookieConsent('rejected')
    page = await pageLoad()
    page.metricool.initMetricool()
    page.suppression.applyAnalyticsAccount(null)
    expect(metricoolScripts()).toHaveLength(0)
  })
})

describe('index.html', () => {
  it('no longer loads Metricool before the choice', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const html = fs.readFileSync(path.resolve(__dirname, '../../../index.html'), 'utf8')
    expect(html).not.toMatch(/tracker\.metricool\.com/)
    expect(html).not.toMatch(/beTracker/)
  })
})
