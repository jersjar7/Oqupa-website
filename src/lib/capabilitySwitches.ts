// F-07 on the website — server switches for new capabilities.
//
// One document per Firebase project, `config/capabilities`, field `switches`:
// a map of capability name -> boolean, the same document the Cloud Functions
// read (oqupa/functions/lib/capabilities.js). `config` is world-readable and
// server-write-only, so no client can flip a switch.
//
// THE RULE, as on the server: a capability is ON only when its switch is
// literally `true`. A missing document, a missing name, a string, a number or
// a failed read all mean OFF — so a new capability ships dark until someone
// writes `true` into that project's document.
//
// Firebase is imported lazily, so a component that only asks for a switch
// does not pull the SDK into a test or a page that never reads one.
import { useSyncExternalStore } from 'react'

export type Switches = Record<string, boolean>

const CACHE_MS = 60 * 1000

let cached: Switches = {}
let cachedAt = 0
let inFlight: Promise<Switches> | null = null
const listeners = new Set<() => void>()

/** Keeps only entries whose value is a real boolean. */
export function parseSwitches(data: unknown): Switches {
  const raw = (data as { switches?: unknown } | null | undefined)?.switches
  const out: Switches = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'boolean') out[name] = value
  }
  return out
}

export function isSwitchOn(switches: Switches, name: string): boolean {
  return switches[name] === true
}

/**
 * Every switch in this project's document. A good read is remembered for a
 * minute; a failed read answers "all off" and is not remembered.
 */
export async function readCapabilitySwitches(): Promise<Switches> {
  if (cachedAt && Date.now() - cachedAt < CACHE_MS) return cached
  if (inFlight) return inFlight
  inFlight = (async () => {
    try {
      const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
      const snap = await getDoc(doc(db, 'config', 'capabilities'))
      cached = parseSwitches(snap.exists() ? snap.data() : undefined)
      cachedAt = Date.now()
      listeners.forEach((l) => l())
      return cached
    } catch {
      return {}
    } finally {
      inFlight = null
    }
  })()
  return inFlight
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  void readCapabilitySwitches()
  return () => listeners.delete(listener)
}

/**
 * Whether one capability is on. `false` until the document has been read
 * (and whenever it cannot be), so a caller always has the old behaviour to
 * fall back on.
 */
export function useCapabilitySwitch(name: string): boolean {
  return useSyncExternalStore(subscribe, () => isSwitchOn(cached, name), () => false)
}

/** Tests only: forget the remembered document. */
export function __resetCapabilitySwitchesForTests() {
  cached = {}
  cachedAt = 0
  inFlight = null
}
