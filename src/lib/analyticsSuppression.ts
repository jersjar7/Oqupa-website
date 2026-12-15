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
 * TWO PURPOSES (DISC-13, "Elegir cookies"): the choice is really two —
 *   measurement — Google Analytics (lib/analytics.ts): how Oqupa is used.
 *   ads         — the Meta pixel (lib/metaPixel.ts): whether our ads work.
 * "Aceptar" turns both on, "Rechazar" both off, and the Elegir window can
 * turn on one of them (stored as choice 'custom' with `measurement` and `ads`
 * booleans, same `v`, so a visitor who already chose is not asked again).
 * Each sender names its purpose; a sender that names none needs both.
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
/** What the banner shows: one of the two buttons, or a mix from Elegir. */
export type CookieState = CookieChoice | 'custom'
/** What each optional cookie is for. */
export type CookiePurpose = 'measurement' | 'ads'
export interface CookiePurposes {
  measurement: boolean
  ads: boolean
}
/** A sender's purpose; `all` (the default) needs every purpose accepted. */
type Need = CookiePurpose | 'all'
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

const ALL_ON: CookiePurposes = { measurement: true, ads: true }
const ALL_OFF: CookiePurposes = { measurement: false, ads: false }

function stateOf(p: CookiePurposes): CookieState {
  if (p.measurement && p.ads) return 'accepted'
  if (!p.measurement && !p.ads) return 'rejected'
  return 'custom'
}

function readConsent(): CookiePurposes | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { v?: unknown; choice?: unknown; measurement?: unknown; ads?: unknown }
    if (parsed?.v !== CONSENT_VERSION) return null
    if (parsed.choice === 'accepted') return { ...ALL_ON }
    if (parsed.choice === 'rejected') return { ...ALL_OFF }
    if (parsed.choice === 'custom' && typeof parsed.measurement === 'boolean' && typeof parsed.ads === 'boolean') {
      return { measurement: parsed.measurement, ads: parsed.ads }
    }
    return null
  } catch {
    return null
  }
}

function writeConsent(p: CookiePurposes): void {
  const choice = stateOf(p)
  try {
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify(
        choice === 'custom'
          ? { v: CONSENT_VERSION, choice, measurement: p.measurement, ads: p.ads, at: new Date().toISOString() }
          : { v: CONSENT_VERSION, choice, at: new Date().toISOString() },
      ),
    )
  } catch {
    /* storage blocked — the choice holds for this page only, and is asked again next time */
  }
}

/** Each purpose's own cookies (first-party, set by Google's and Meta's scripts). */
const PURPOSE_COOKIE: Record<CookiePurpose, RegExp> = {
  measurement: /^(_ga|_ga_.+|_gid|_gat.*)$/,
  ads: /^(_fbp|_fbc)$/,
}

/**
 * When a purpose is turned off, remove the cookies an earlier "Aceptar" left.
 * Google sets them on the top domain (.oqupa.com), so both forms are expired.
 */
function clearCookies(pattern: RegExp): void {
  try {
    const host = location.hostname
    const parts = host.split('.')
    const domains = ['', host, parts.length > 1 ? '.' + parts.slice(-2).join('.') : host]
    for (const pair of document.cookie.split(';')) {
      const name = pair.split('=')[0]?.trim()
      if (!name || !pattern.test(name)) continue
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
let consent: CookiePurposes | null = readConsent()
let held: Array<{ send: () => void; need: Need }> = []
const listeners = new Set<{ listener: (suppressed: boolean) => void; need: Need }>()
const consentListeners = new Set<(choice: CookieState | null) => void>()

function consented(need: Need): boolean {
  if (!consent) return false
  return need === 'all' ? consent.measurement && consent.ads : consent[need]
}

function effective(need: Need = 'all'): Effective {
  if (privatePage) return 'off'
  if (!consented(need)) return 'off'
  return team
}

const NEEDS: Need[] = ['all', 'measurement', 'ads']
type Snapshot = Record<Need, Effective>
function snapshot(): Snapshot {
  return { all: effective('all'), measurement: effective('measurement'), ads: effective('ads') }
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
 * True when a sender for `purpose` may load and send now: the visitor allowed
 * that purpose AND sign-in is known to be a guest or a non-team account.
 * Without a purpose, every purpose must be allowed.
 */
export function isAnalyticsAllowed(purpose: Need = 'all'): boolean {
  return effective(purpose) === 'on'
}

/**
 * Run `send` now, hold it until sign-in is known, or drop it. Every analytics
 * event on the website goes through here, naming its purpose. Without consent
 * for that purpose it is dropped — never queued for later.
 */
export function whenAnalyticsAllowed(send: () => void, purpose: Need = 'all'): void {
  const now = effective(purpose)
  if (now === 'on') run(send)
  else if (now === 'pending' && held.length < MAX_HELD) held.push({ send, need: purpose })
}

/**
 * Re-evaluate after either input changed: flush or drop held events, and tell
 * the senders when sending starts or stops.
 */
function settle(before: Snapshot, teamWasPending: boolean): void {
  const after = snapshot()
  const queue = held
  held = []
  for (const item of queue) {
    const now = after[item.need]
    if (now === 'on') run(item.send)
    else if (now === 'pending') held.push(item)
  }
  for (const need of NEEDS) {
    const wasOn = before[need] === 'on'
    const isOn = after[need] === 'on'
    // Also told when sign-in first becomes known, as before consent existed.
    if (wasOn !== isOn || (teamWasPending && team !== 'pending')) {
      listeners.forEach((l) => {
        if (l.need === need) run(() => l.listener(!isOn))
      })
    }
  }
}

/** Called whenever Firebase says who is signed in (null = nobody). */
export function applyAnalyticsAccount(email: string | null | undefined): void {
  setAnalyticsSuppressed(isTeamEmail(email))
}

export function setAnalyticsSuppressed(suppressed: boolean): void {
  const before = snapshot()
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
  const before = snapshot()
  privatePage = on
  if (on) held = []
  settle(before, false)
}

/**
 * The visitor's cookie choice — 'accepted', 'rejected', or 'custom' for a mix
 * chosen in Elegir — or null before one is made (or after a version bump).
 */
export function getCookieConsent(): CookieState | null {
  return consent ? stateOf(consent) : null
}

/** Each purpose on or off, or null before a choice. */
export function getCookiePurposes(): CookiePurposes | null {
  return consent ? { ...consent } : null
}

/** Record "Aceptar" or "Rechazar" from the banner. Takes effect immediately. */
export function setCookieConsent(choice: CookieChoice): void {
  setCookiePurposes(choice === 'accepted' ? ALL_ON : ALL_OFF)
}

/**
 * Record a choice per purpose (Elegir cookies). Takes effect immediately: a
 * purpose turned off stops sending at once and its cookies are removed.
 */
export function setCookiePurposes(next: CookiePurposes): void {
  const before = snapshot()
  const previous = consent
  const chosen = { measurement: next.measurement === true, ads: next.ads === true }
  writeConsent(chosen)
  consent = chosen
  settle(before, false)
  for (const purpose of ['measurement', 'ads'] as const) {
    if (!chosen[purpose]) clearCookies(PURPOSE_COOKIE[purpose])
  }
  const changed = !previous || previous.measurement !== chosen.measurement || previous.ads !== chosen.ads
  if (changed) {
    const state = stateOf(chosen)
    consentListeners.forEach((l) => run(() => l(state)))
  }
}

/** For the banner: told whenever the choice changes. */
export function onCookieConsentChange(listener: (choice: CookieState | null) => void): () => void {
  consentListeners.add(listener)
  return () => {
    consentListeners.delete(listener)
  }
}

/**
 * Told `true` when sending for `purpose` stops and `false` when it (re)starts.
 * Without a purpose: when sending for every purpose stops or starts.
 */
export function onAnalyticsSuppressionChange(
  listener: (suppressed: boolean) => void,
  purpose: Need = 'all',
): () => void {
  const entry = { listener, need: purpose }
  listeners.add(entry)
  return () => {
    listeners.delete(entry)
  }
}

export const __testing = { MAX_HELD, FLAG_KEY, CONSENT_KEY, CONSENT_VERSION }
