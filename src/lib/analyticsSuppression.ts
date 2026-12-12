/**
 * The ONE switch every analytics sender on the website goes through: Firebase
 * / GA4 (lib/analytics.ts) and the Meta pixel (lib/metaPixel.ts). A sender
 * starts, and an event is sent, only when BOTH of these are true:
 *
 *   1. The visitor chose "Aceptar" in the cookie banner.
 *
 *        "I am okay to add the cookie choice" — Jerson, 2026-12-07, so the
 *        Meta pixel can stay legally. Peru's regulator fined La República in
 *        2024 (RD 100-2024) for loading marketing cookies before consent: the
 *        visitor must be able to accept or refuse BEFORE the trackers load.
 *
 *   2. The visitor is not a team account.
 *
 *        "Please do not include in our analytics anything done with my admin
 *         account so we do not fake numbers. Make this a rule for any of our
 *         Equipo board emails."  — Jerson, 2026-11-02 (ADR-050)
 *
 * NOT covered, on purpose: our own listing counters (recordListingCounts /
 * recordListingView). They are first-party, set no cookie, and keep working
 * whatever the visitor chose.
 *
 * CONSENT
 *   unknown  — no choice yet. Nothing loads and every event is DROPPED, not
 *              queued: an event from before the choice is never sent later.
 *              The current page's view is the one exception — the senders
 *              report it themselves as they start, right after "Aceptar".
 *   accepted — the team rule below decides.
 *   rejected — nothing loads, nothing is sent. Switching from accepted to
 *              rejected stops sending at once; the next page load loads nothing.
 *   Stored as { v: 1, choice, at } under CONSENT_KEY. A stored choice with a
 *   different `v` counts as no choice, so the banner asks again.
 *
 * TEAM ACCOUNT (once consent is accepted)
 *   pending — the page has just loaded and Firebase has not yet said who is
 *             signed in. Events are HELD (bounded) instead of sent, so a team
 *             account's first page view is not counted in the gap.
 *   on      — no account, or a non-team account: send.
 *   off     — a team account: drop.
 *   The browser remembers that the last account signed in here was a team one
 *   (localStorage), so the next page load starts in `off` rather than
 *   `pending`. Remembering is a convenience: if storage is blocked the page
 *   still works and the account check still applies once sign-in is known.
 */
import { isTeamEmail } from '@/app/features/access/people'
import { isPrivatePath } from './privatePaths'

type TeamState = 'pending' | 'on' | 'off'
export type CookieChoice = 'accepted' | 'rejected'
/** What senders see: send, hold until sign-in is known, or drop. */
type Effective = 'pending' | 'on' | 'off'

const FLAG_KEY = 'oqupa:analytics-team-account'
const CONSENT_KEY = 'oqupa:cookie-consent'
/** Bump to ask every visitor again (e.g. a new tracker in the banner text). */
const CONSENT_VERSION = 1
/** Held events while sign-in is unknown. A guard, not a buffer to rely on. */
const MAX_HELD = 100

function readFlag(): boolean {
  try {
    return localStorage.getItem(FLAG_KEY) === '1'
  } catch {
    return false
  }
}

function writeFlag(team: boolean): void {
  try {
    if (team) localStorage.setItem(FLAG_KEY, '1')
    else localStorage.removeItem(FLAG_KEY)
  } catch {
    /* storage blocked — the in-memory state still applies */
  }
}

function readConsent(): CookieChoice | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { v?: unknown; choice?: unknown }
    if (parsed?.v !== CONSENT_VERSION) return null
    return parsed.choice === 'accepted' || parsed.choice === 'rejected' ? parsed.choice : null
  } catch {
    return null
  }
}

function writeConsent(choice: CookieChoice): void {
  try {
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ v: CONSENT_VERSION, choice, at: new Date().toISOString() }),
    )
  } catch {
    /* storage blocked — the choice holds for this page only, and is asked again next time */
  }
}

/** Meta's and Google Analytics' own cookies (first-party, set by their scripts). */
const MEASUREMENT_COOKIE = /^(_fbp|_fbc|_ga|_ga_.+|_gid|_gat.*)$/

/**
 * On "Rechazar", remove the measurement cookies an earlier "Aceptar" left.
 * Google sets them on the top domain (.oqupa.com), so both forms are expired.
 */
function clearMeasurementCookies(): void {
  try {
    const host = location.hostname
    const parts = host.split('.')
    const domains = ['', host, parts.length > 1 ? '.' + parts.slice(-2).join('.') : host]
    for (const pair of document.cookie.split(';')) {
      const name = pair.split('=')[0]?.trim()
      if (!name || !MEASUREMENT_COOKIE.test(name)) continue
      for (const d of domains) {
        document.cookie =
          `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/` + (d ? `; domain=${d}` : '')
      }
    }
  } catch {
    /* no document (tests, workers) or cookies blocked — nothing to clear */
  }
}

let team: TeamState = readFlag() ? 'off' : 'pending'
/**
 * PRIVATE PAGE (NEG-05): an owner report's address is its key, and Google
 * Analytics and Meta both record the page address. Nothing loads and nothing is
 * sent while one is on screen — set at load from the address, and by the page
 * itself as it opens and closes.
 */
let privatePage = (() => {
  try {
    return isPrivatePath(window.location.pathname)
  } catch {
    return false
  }
})()
let consent: CookieChoice | null = readConsent()
let held: Array<() => void> = []
const listeners = new Set<(suppressed: boolean) => void>()
const consentListeners = new Set<(choice: CookieChoice | null) => void>()

function effective(): Effective {
  if (privatePage) return 'off'
  if (consent !== 'accepted') return 'off'
  return team
}

function run(fn: () => void): void {
  try {
    fn()
  } catch {
    /* measurement must never break the page, or the next sender */
  }
}

/** True while a team account is signed in (or remembered on this browser). */
export function isAnalyticsSuppressed(): boolean {
  return team === 'off'
}

/**
 * True when senders may load and send now: the visitor accepted cookies AND
 * sign-in is known to be a guest or a non-team account.
 */
export function isAnalyticsAllowed(): boolean {
  return effective() === 'on'
}

/**
 * Run `send` now, hold it until sign-in is known, or drop it. Every analytics
 * event on the website goes through here. Without accepted consent it is
 * dropped — never queued for later.
 */
export function whenAnalyticsAllowed(send: () => void): void {
  const now = effective()
  if (now === 'on') run(send)
  else if (now === 'pending' && held.length < MAX_HELD) held.push(send)
}

/**
 * Re-evaluate after either input changed: flush or drop held events, and tell
 * the senders when sending starts or stops.
 */
function settle(before: Effective, teamWasPending: boolean): void {
  const after = effective()
  if (after !== 'pending') {
    const queue = held
    held = []
    if (after === 'on') queue.forEach(run)
  }
  const wasOn = before === 'on'
  const isOn = after === 'on'
  // Also told when sign-in first becomes known, as before consent existed.
  if (wasOn !== isOn || (teamWasPending && team !== 'pending')) {
    listeners.forEach((l) => run(() => l(!isOn)))
  }
}

/** Called whenever Firebase says who is signed in (null = nobody). */
export function applyAnalyticsAccount(email: string | null | undefined): void {
  setAnalyticsSuppressed(isTeamEmail(email))
}

export function setAnalyticsSuppressed(suppressed: boolean): void {
  const before = effective()
  const teamWasPending = team === 'pending'
  writeFlag(suppressed)
  team = suppressed ? 'off' : 'on'
  settle(before, teamWasPending)
}

/**
 * An owner report page opened: see PRIVATE PAGE above. One way, for the rest
 * of this page load: once a report was on screen, Back can put its address
 * in the bar before the page re-renders, and a sender started after leaving
 * would record it (break-it NEG-05 #1). A new page load starts fresh.
 */
export function setPrivatePage(on: boolean): void {
  if (!on || privatePage) return
  const before = effective()
  privatePage = on
  if (on) held = []
  settle(before, false)
}

/** The visitor's cookie choice, or null before one is made (or after a version bump). */
export function getCookieConsent(): CookieChoice | null {
  return consent
}

/** Record "Aceptar" or "Rechazar" from the banner. Takes effect immediately. */
export function setCookieConsent(choice: CookieChoice): void {
  const before = effective()
  writeConsent(choice)
  const changed = consent !== choice
  consent = choice
  if (choice === 'rejected') held = []
  settle(before, false)
  if (choice === 'rejected') clearMeasurementCookies()
  if (changed) consentListeners.forEach((l) => run(() => l(choice)))
}

/** For the banner: told whenever the choice changes. */
export function onCookieConsentChange(listener: (choice: CookieChoice | null) => void): () => void {
  consentListeners.add(listener)
  return () => {
    consentListeners.delete(listener)
  }
}

/** Told `true` when sending stops and `false` when it (re)starts. */
export function onAnalyticsSuppressionChange(listener: (suppressed: boolean) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const __testing = { MAX_HELD, FLAG_KEY, CONSENT_KEY, CONSENT_VERSION }
