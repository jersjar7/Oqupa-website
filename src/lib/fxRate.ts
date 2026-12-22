// PAY-06 / DEC-4 — the one stored US$ -> S/ rate behind every "aprox. S/. …".
//
// `config/fxRate` ({usdToPen, rateDate}) is written once a day by the server
// (functions/lib/fx-rate.js, from BCRP) and is world-readable like all of
// `config`. This file only READS it. It is DISPLAY ONLY: the card is charged in
// US$ by Stripe, and no amount sent to a payment ever comes from here.
//
// Rounding is the designs': to the nearest 10 céntimos (4.99 × 3.75 = S/ 18.70).
// Firebase is imported lazily, as in capabilitySwitches.ts.
import { useSyncExternalStore } from 'react'

export interface FxRate {
  usdToPen: number
  rateDate: string
}

const CACHE_MS = 60 * 60 * 1000
const MIN_RATE = 2
const MAX_RATE = 6
// A rate older than this is hidden rather than shown: the line is "aprox.", not wrong by a week of drift.
const MAX_AGE_DAYS = 7

let cached: FxRate | null = null
let cachedAt = 0
let inFlight: Promise<FxRate | null> | null = null
const listeners = new Set<() => void>()

/** A usable rate document, or null. */
export function parseFxRate(data: unknown): FxRate | null {
  const d = data as { usdToPen?: unknown; rateDate?: unknown } | null | undefined
  if (!d || typeof d.usdToPen !== 'number' || !Number.isFinite(d.usdToPen)) return null
  if (d.usdToPen < MIN_RATE || d.usdToPen > MAX_RATE) return null
  if (typeof d.rateDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.rateDate)) return null
  return { usdToPen: d.usdToPen, rateDate: d.rateDate }
}

/** False when the rate's date is more than a week old (or in a broken format). */
export function isFresh(rate: FxRate, nowMs: number = Date.now()): boolean {
  const t = Date.parse(`${rate.rateDate}T00:00:00Z`)
  return Number.isFinite(t) && (nowMs - t) / 86400000 <= MAX_AGE_DAYS
}

/** US$ cents -> S/ cents, to the nearest 10 céntimos. */
export function approxSolesCents(usdCents: number, rate: number): number {
  return Math.round((usdCents * rate) / 10) * 10
}

/** "aprox. S/. 18.70", or null when there is no usable rate. */
export function formatApproxSoles(usdCents: number, rate: number | null | undefined): string | null {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null
  return `aprox. S/. ${(approxSolesCents(usdCents, rate) / 100).toFixed(2)}`
}

export async function readFxRate(): Promise<FxRate | null> {
  if (cachedAt && Date.now() - cachedAt < CACHE_MS) return cached
  if (inFlight) return inFlight
  inFlight = (async () => {
    try {
      const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
      const snap = await getDoc(doc(db, 'config', 'fxRate'))
      const parsed = snap.exists() ? parseFxRate(snap.data()) : null
      cached = parsed && isFresh(parsed) ? parsed : null
      cachedAt = Date.now()
    } catch {
      cached = null // a failed read is not remembered: the next screen tries again
      cachedAt = 0
    } finally {
      inFlight = null
      listeners.forEach((l) => l())
    }
    return cached
  })()
  return inFlight
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  void readFxRate()
  return () => listeners.delete(listener)
}

/** The stored rate, or null until it is read (and whenever it cannot be). */
export function useFxRate(): FxRate | null {
  return useSyncExternalStore(subscribe, () => cached, () => null)
}

/** Tests only. */
export function __resetFxRateForTests() {
  cached = null
  cachedAt = 0
  inFlight = null
}
