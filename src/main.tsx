import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import SiteToaster from '@/app/features/firstVisit/SiteToaster'
import './index.css'
import { AnalyticsLogger } from '@/lib/analytics'
import { initErrorBuffer } from '@/lib/errorBuffer'
import { initMetaPixel } from '@/lib/metaPixel'
import { applyAnalyticsAccount } from '@/lib/analyticsSuppression'
import { auth } from '@/lib/firebase'
import { captureAttribution } from '@/lib/attribution'
import { captureArrival } from '@/lib/arrival'
import { watchDraftOwner } from '@/stores/draftOwnerWatch'
import { holdForRedirectReturn } from '@/lib/redirectSignIn'
import { captureFirstPaint } from '@/app/features/phoneListing/phoneListing'
import { stripReportFragment, stripCalendarReturn, stripAiConnectRequest } from '@/lib/privatePaths'

// NEG-05: an owner report link's '#<senderKey>' leaves the address bar before
// anything else runs, not when the page's own code has downloaded.
stripReportFragment()
// VAR-03: the title and price the server already put in a listing link's HTML, read before React replaces it.
captureFirstPaint()
// LEAD-05: Google's one-time code on /app/calendario leaves the address bar
// before analytics, attribution or the router can see it.
stripCalendarReturn()
// AI-00: the consent request id on /app/conectar-ia is a key for 30 minutes.
stripAiConnectRequest()

// Buffer recent client errors so the /reportar form can auto-attach them.
initErrorBuffer()

// Record how this visit arrived BEFORE anything can navigate and rewrite the
// URL — the campaign tags live in the address bar and are gone once React
// Router replaces it.
captureAttribution()
// ADR-058: how this visit arrived, for an owner's "Desde dónde llegan".
captureArrival()
// VAR-04: a Google sign-in coming back from its redirect is finished by the page it returns to; until then no profile guard runs on it.
holdForRedirectReturn(window.location.pathname)
// A different account signing in on this tab never inherits the publishing
// draft (hostile review of the wizard fixes, #1).
watchDraftOwner()

// Production only; see metaPixel.ts. Loads only after the visitor chose
// "Aceptar" in the cookie banner and Firebase says no team account is signed
// in (ADR-050). See analyticsSuppression.ts.
initMetaPixel()

// Settle "is a team account signed in?" as soon as the saved session is read,
// independent of when the auth store starts listening. Events held until then
// are sent, or dropped for a team account. authStore keeps it current after.
auth
  .authStateReady()
  .then(() => applyAnalyticsAccount(auth.currentUser?.email ?? null))
  .catch(() => applyAnalyticsAccount(null))

// Catch unhandled errors outside React
window.addEventListener('error', (event) => {
  AnalyticsLogger.errorOccurred(event.message, 'window.onerror')
})

window.addEventListener('unhandledrejection', (event) => {
  AnalyticsLogger.errorOccurred(String(event.reason), 'unhandledrejection')
})

// After a deploy, a tab still running the previous release can ask for a code
// file that no longer exists. Reload once to pick up the new release instead
// of leaving a blank screen. The timestamp stops a reload loop if the file is
// genuinely missing in the new release too.
const RELOAD_KEY = 'oqupa:preload-reload-at'
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < 60_000) return
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 1,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <SiteToaster />
    </QueryClientProvider>
  </StrictMode>
)
