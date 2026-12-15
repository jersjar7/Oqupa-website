/**
 * Meta pixel — tells Meta that something happened on oqupa.com.
 *
 * WHY IT EXISTS
 * -------------
 * Without it Meta sees a click leave Facebook and nothing after. It cannot tell
 * whether the click became a visitor who looked at three properties or someone
 * who bounced in two seconds, so it optimises for whatever is cheapest to buy —
 * which is bounces. Reporting real events is what lets it find people who act.
 *
 * WHAT IS SENT
 * ------------
 * That an event happened, and a property's district and price band for context.
 * Deliberately NOT sent: names, emails, phone numbers, exact addresses, or
 * anything Meta could use to identify a person on our behalf. Meta calls that
 * "advanced matching" and it improves their attribution; it also hands them
 * customer data, and this platform's position on that is already settled
 * (ADR-006, no PII). If it is ever switched on, it should be a decision with a
 * date on it, not a default someone inherited.
 *
 * PRODUCTION ONLY
 * ---------------
 * Staging shares this dataset, and a developer clicking through the publish
 * wizard fifty times would teach Meta that fifty listings came from nothing.
 * Gated on MODE, not PROD — `vite build` sets PROD for any minified build
 * including the staging deploy, which is a trap this codebase has hit before.
 */

import {
  isAnalyticsAllowed,
  onAnalyticsSuppressionChange,
  whenAnalyticsAllowed,
} from './analyticsSuppression'

const DATASET_ID = '4589259354641565'

type FbqFn = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean }

declare global {
  interface Window {
    fbq?: FbqFn
    _fbq?: FbqFn
  }
}

const isProduction = import.meta.env.MODE === 'production'

let started = false
let requested = false

/**
 * Load the pixel and report the first page view.
 *
 * Injected at runtime rather than pasted into index.html so that it loads on
 * production only, and so the dataset id lives beside the code that documents
 * what it is for.
 *
 * COOKIE CHOICE + TEAM ACCOUNTS (2026-12-07, ADR-050): loading itself
 * reports a PageView and sets Meta's cookie, so the script is never requested
 * until the visitor chose "Aceptar" AND sign-in is known to be a non-team
 * account. Its purpose is "Anuncios" (DISC-13): choosing only "Medición" in
 * Elegir cookies never loads it. The PageView sent as it loads right after "Aceptar" is the current
 * page's view. If the visitor switches to "Rechazar", or a team account signs
 * in, consent is revoked (Meta then sends nothing) and granted again when both
 * conditions hold. See analyticsSuppression.ts.
 */
export function initMetaPixel(): void {
  if (!isProduction || started || typeof window === 'undefined') return
  requested = true
  if (!isAnalyticsAllowed('ads')) return
  start()
}

onAnalyticsSuppressionChange((suppressed) => {
  if (!isProduction || typeof window === 'undefined') return
  if (!started) {
    if (!suppressed && requested) start()
    return
  }
  try {
    window.fbq?.('consent', suppressed ? 'revoke' : 'grant')
  } catch {
    /* blocked; nothing is being sent anyway */
  }
}, 'ads')

function start(): void {
  started = true

  /* eslint-disable */
  // Meta's standard loader, unchanged apart from formatting. It creates the
  // fbq() queue so calls made before the script arrives are not lost.
  ;(function (f: any, b: Document, e: string, v: string, n?: any, t?: any, s?: any) {
    if (f.fbq) return
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments)
    }
    if (!f._fbq) f._fbq = n
    n.push = n
    n.loaded = true
    n.version = '2.0'
    n.queue = []
    t = b.createElement(e) as HTMLScriptElement
    t.async = true
    t.src = v
    s = b.getElementsByTagName(e)[0]
    s.parentNode!.insertBefore(t, s)
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js')
  /* eslint-enable */

  window.fbq?.('init', DATASET_ID)
  window.fbq?.('track', 'PageView')
}

/**
 * Report a standard Meta event.
 *
 * Silent when the pixel is not loaded, which is every non-production build and
 * any browser where the script was blocked. Measurement must never be the thing
 * that breaks the page.
 */
export function trackMeta(event: string, params?: Record<string, unknown>): void {
  if (!isProduction || typeof window === 'undefined') return
  whenAnalyticsAllowed(() => {
    try {
      window.fbq?.('track', event, params)
    } catch {
      /* an ad blocker ate it; not our problem to solve */
    }
  }, 'ads')
}

/** For events Meta has no standard name for. */
export function trackMetaCustom(event: string, params?: Record<string, unknown>): void {
  if (!isProduction || typeof window === 'undefined') return
  whenAnalyticsAllowed(() => {
    try {
      window.fbq?.('trackCustom', event, params)
    } catch {
      /* see trackMeta */
    }
  }, 'ads')
}

export const __testing = { DATASET_ID, isProduction }
