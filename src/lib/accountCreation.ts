import { create } from 'zustand'

// While an email account is being created and its profile saved, the page
// doing it must stay: Firebase reports the person signed in the moment the
// account exists, and the sign-in pages' GuestGuard used to send them on
// before the profile was saved — so a failed save went unseen and left an
// account with no profile (hostile review 2026-11-02, item 1a).
//
// Clickwrap (hostile review 2026-12-12): the sign-in is shared by every tab,
// so the other tabs must know too — otherwise a second open tab sees a
// Google sign-in with no profile (the terms sheet is up in the first tab)
// and signs it out, or "repairs" an email sign-up's profile without the
// acceptance. A note in localStorage, naming the tab, tells them.

const useAccountCreationStore = create<{ inFlight: boolean }>(() => ({ inFlight: false }))

const NOTE_KEY = 'oqupa_account_creation'
const TAB_KEY = 'oqupa_tab_id'
/** A note older than this is from a tab that was closed mid-way. */
export const ACCOUNT_CREATION_NOTE_TTL_MS = 15 * 60 * 1000

function tabId(): string {
  try {
    let id = sessionStorage.getItem(TAB_KEY)
    if (!id) {
      id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
      sessionStorage.setItem(TAB_KEY, id)
    }
    return id
  } catch {
    return 'no-storage'
  }
}

function readNote(): { tab: string; at: number } | null {
  try {
    const raw = localStorage.getItem(NOTE_KEY)
    if (!raw) return null
    const note = JSON.parse(raw) as { tab?: unknown; at?: unknown }
    return typeof note.tab === 'string' && typeof note.at === 'number' ? { tab: note.tab, at: note.at } : null
  } catch {
    return null
  }
}

export const accountCreation = {
  begin: () => {
    useAccountCreationStore.setState({ inFlight: true })
    try {
      localStorage.setItem(NOTE_KEY, JSON.stringify({ tab: tabId(), at: Date.now() }))
    } catch {
      // Without storage only this tab knows; as before.
    }
  },
  end: () => {
    useAccountCreationStore.setState({ inFlight: false })
    try {
      if (readNote()?.tab === tabId()) localStorage.removeItem(NOTE_KEY)
    } catch {
      // Nothing to clear.
    }
  },
  isInFlight: () => useAccountCreationStore.getState().inFlight,
  /**
   * Another open tab is creating an account right now. A note left by THIS
   * tab before a reload does not count — the reload ended it.
   */
  isInFlightElsewhere: (now = Date.now()) => {
    const note = readNote()
    return Boolean(note && note.tab !== tabId() && now - note.at < ACCOUNT_CREATION_NOTE_TTL_MS)
  },
}

/** For components: re-renders when an account creation starts or ends. */
export function useAccountCreationInFlight(): boolean {
  return useAccountCreationStore((s) => s.inFlight)
}
