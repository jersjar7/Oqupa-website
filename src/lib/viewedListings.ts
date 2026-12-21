// WEB-CARD (K20): «YA LA VISTE» — the houses this browser already opened. Kept in
// this browser only (nothing is sent anywhere); the 300 most recent.
import { useSyncExternalStore } from 'react'

const KEY = 'oqupa:viewed-listings'
const MAX = 300
const listeners = new Set<() => void>()
let cache: string[] | null = null

function read(): string[] {
  if (cache) return cache
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    cache = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
  } catch {
    cache = []
  }
  return cache
}

export function markListingViewed(id: string): void {
  const ids = read()
  if (ids[0] === id) return
  cache = [id, ...ids.filter((x) => x !== id)].slice(0, MAX)
  try { localStorage.setItem(KEY, JSON.stringify(cache)) } catch { /* private window: it lasts until the page closes */ }
  listeners.forEach((l) => l())
}

export function isListingViewed(id: string): boolean {
  return read().includes(id)
}

export function useListingViewed(id: string): boolean {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    () => read().includes(id),
    () => false,
  )
}

/** Test hook: forget the in-memory copy so the next read goes to storage. */
export function resetViewedListingsCache(): void { cache = null }
