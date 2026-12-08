/**
 * Metricool — counts website visits (which pages, where visitors came from)
 * for the marketing dashboard.
 *
 * It used to load from index.html on every page, before any choice. Since the
 * cookie choice (2026-12-07) it goes through the same switch as Meta and
 * Google Analytics (analyticsSuppression.ts): the script is requested only
 * after "Aceptar", and never for a team account (ADR-050).
 *
 * WHAT IT DOES
 * ------------
 * be.js defines `beTracker.t()`, which sends ONE image request to
 * tracker.metricool.com with the page address, the window size and the
 * referrer. Nothing else: no listeners, nothing on later navigation. So
 * "stopping" after "Rechazar" means making sure t() is never called again —
 * it is replaced with a no-op.
 *
 * PRODUCTION ONLY
 * ---------------
 * The hash below is oqupa.com's Metricool site. Staging and local
 * development used to send their visits to it too; gated on MODE, not PROD,
 * like metaPixel.ts (`vite build` sets PROD for the staging deploy as well).
 */
import { isAnalyticsAllowed, onAnalyticsSuppressionChange } from './analyticsSuppression'

const SCRIPT_URL = 'https://tracker.metricool.com/resources/be.js'
const SITE_HASH = '926ef697b0cd5b2cd00f8d734276965d'

declare global {
  interface Window {
    beTracker?: { t?: (params?: Record<string, unknown>) => void }
  }
}

const isProduction = import.meta.env.MODE === 'production'

let started = false
let requested = false
/** True while sending is allowed; read again when the script arrives. */
let allowed = false

/** Load Metricool and count this page, once the visitor allows it. */
export function initMetricool(): void {
  if (!isProduction || started || typeof window === 'undefined') return
  requested = true
  if (!isAnalyticsAllowed()) return
  start()
}

onAnalyticsSuppressionChange((suppressed) => {
  if (!isProduction || typeof window === 'undefined') return
  allowed = !suppressed
  if (!suppressed && requested && !started) start()
  if (suppressed) silence()
})

/** Never let a loaded tracker send again on this page. */
function silence(): void {
  try {
    if (window.beTracker) window.beTracker.t = () => {}
  } catch {
    /* nothing loaded */
  }
}

function start(): void {
  started = true
  allowed = true
  try {
    const script = document.createElement('script')
    script.async = true
    script.src = SCRIPT_URL
    script.onload = () => {
      // The visitor may have chosen "Rechazar" while the script was loading.
      if (!allowed) return silence()
      try {
        window.beTracker?.t?.({ hash: SITE_HASH })
      } catch {
        /* measurement must never break the page */
      }
    }
    ;(document.head || document.documentElement).appendChild(script)
  } catch {
    /* blocked; nothing is sent */
  }
}

export const __testing = { SCRIPT_URL, SITE_HASH, isProduction }
