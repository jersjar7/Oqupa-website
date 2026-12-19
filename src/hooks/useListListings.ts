import { useState, useEffect, useMemo } from 'react'
import { firestoreService } from '@/services/firestoreService'
import type { ListingWithProperty } from '@/types/explore'
import { useBlockedOwnerIds, withoutBlocked } from '@/app/features/blocking/blockedOwnersStore'

export function useListListings(listingIds: string[]) {
  const [items, setItems] = useState<ListingWithProperty[]>([])
  const [isLoading, setIsLoading] = useState(false)
  /** Ids that no longer resolve to a listing (deleted), after a load. */
  const [missingIds, setMissingIds] = useState<string[]>([])
  /** Ids whose load failed (offline, an error) — they may well exist. */
  const [failedIds, setFailedIds] = useState<string[]>([])

  // Bumped by retry() to load again (audit 2026-11-02).
  const [attempt, setAttempt] = useState(0)
  const key = listingIds.join(',')

  useEffect(() => {
    if (listingIds.length === 0) {
      setItems([])
      return
    }
    let cancelled = false
    setIsLoading(true)
    // One failed fetch no longer blanks the whole list (hostile review
    // 2026-10-25): each listing loads on its own.
    Promise.allSettled(listingIds.map((id) => firestoreService.getListingWithProperty(id)))
      .then((results) => {
        if (cancelled) return
        const found: ListingWithProperty[] = []
        const missing: string[] = []
        const failed: string[] = []
        results.forEach((r, i) => {
          if (r.status === 'fulfilled' && r.value) found.push(r.value)
          else if (r.status === 'fulfilled') missing.push(listingIds[i]!)
          else failed.push(listingIds[i]!)
        })
        setItems(found)
        setMissingIds(missing)
        setFailedIds(failed)
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  // BLK-01: a blocked publisher's saved listings are hidden from Guardados,
  // as on the app; they come back on unblock.
  const blocked = useBlockedOwnerIds()
  const visible = useMemo(() => withoutBlocked(items, blocked), [items, blocked])

  return { items: visible, isLoading, missingIds, failedIds, retry: () => setAttempt((n) => n + 1) }
}
