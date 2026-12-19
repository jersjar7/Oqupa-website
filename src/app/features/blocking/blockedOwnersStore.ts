// BLK-01 (ADR-099 #4, partly supersedes ADR-047's «on this phone»): a block
// follows the account. The website reads the same list as the app —
// users/{uid}/blockedOwners/{ownerId} = {name?, photoKey?, blockedAt} —
// live, so a block or unblock on the app shows here at once and the other
// way round. Only the account itself can read it (firestore.rules).
//
// Behind the `accountBlocks` switch (the app's has the same name); off, the
// website hides nobody, as before. A visitor has no list on the website.
import { useSyncExternalStore } from 'react'

export const ACCOUNT_BLOCKS_SWITCH = 'accountBlocks'

export interface BlockedOwner {
  ownerId: string
  /** The name she saw when she blocked him. */
  name?: string
  /** His photo key then (an R2 key, never an address). */
  photoKey?: string
}

export interface BlockedOwnersState {
  uid: string | null
  owners: BlockedOwner[]
  ids: ReadonlySet<string>
  /** The list has arrived for `uid`. */
  ready: boolean
  /** The read failed (offline or refused): not «nobody blocked». */
  failed: boolean
}

export interface BlockedOwnersSource {
  watch(uid: string, next: (owners: BlockedOwner[]) => void, fail: (e: Error) => void): () => void
}

const EMPTY: BlockedOwnersState = { uid: null, owners: [], ids: new Set(), ready: false, failed: false }

export function createBlockedOwnersStore(source: BlockedOwnersSource) {
  let state = EMPTY
  let stopWatching: (() => void) | null = null
  const listeners = new Set<() => void>()
  const set = (next: BlockedOwnersState) => {
    state = next
    listeners.forEach((l) => l())
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** Reads `uid`'s list live (once per account). */
    start(uid: string) {
      if (state.uid === uid && stopWatching) return
      stopWatching?.()
      set({ ...EMPTY, uid })
      stopWatching = source.watch(
        uid,
        (owners) => {
          if (state.uid !== uid) return
          set({ uid, owners, ids: new Set(owners.map((o) => o.ownerId)), ready: true, failed: false })
        },
        () => {
          if (state.uid !== uid) return
          set({ ...state, ready: false, failed: true })
        },
      )
    },
    /** Signed out, or the switch is off: nobody is hidden. */
    stop() {
      stopWatching?.()
      stopWatching = null
      if (state !== EMPTY) set(EMPTY)
    },
  }
}

export type BlockedOwnersStore = ReturnType<typeof createBlockedOwnersStore>

/** `items` without the listings of blocked publishers; the same array when none are. */
export function withoutBlocked<T extends { listing: { ownerId: string } }>(items: T[], ids: ReadonlySet<string>): T[] {
  if (ids.size === 0) return items
  const kept = items.filter((i) => !ids.has(i.listing.ownerId))
  return kept.length === items.length ? items : kept
}

// The one the website uses, reading Firestore (loaded lazily, as the
// capability switches do, so a test or page that never blocks skips the SDK).
const firestoreSource: BlockedOwnersSource = {
  watch(uid, next, fail) {
    let unsubscribe: (() => void) | null = null
    let cancelled = false
    void (async () => {
      try {
        const [{ collection, onSnapshot }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
        if (cancelled) return
        unsubscribe = onSnapshot(
          collection(db, 'users', uid, 'blockedOwners'),
          (snap) => next(snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>
            return {
              ownerId: d.id,
              name: typeof data.name === 'string' ? data.name : undefined,
              photoKey: typeof data.photoKey === 'string' ? data.photoKey : undefined,
            }
          })),
          (e) => fail(e),
        )
      } catch (e) {
        if (!cancelled) fail(e as Error)
      }
    })()
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  },
}

export const blockedOwnersStore = createBlockedOwnersStore(firestoreSource)

export function useBlockedOwners(): BlockedOwnersState {
  return useSyncExternalStore(blockedOwnersStore.subscribe, blockedOwnersStore.get, blockedOwnersStore.get)
}

/** Whom the signed-in account blocked (empty for a visitor or with the switch off). */
export function useBlockedOwnerIds(): ReadonlySet<string> {
  return useBlockedOwners().ids
}
