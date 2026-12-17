import { create } from 'zustand'

/**
 * DISC-21: the contact gate opens the same Entrar window with its own words
 * («Entra para contactar») and the listing as the way back. A person whose
 * email is confirmed then confirms the phone over the listing, not in the
 * steps.
 */
export interface EntrarContact {
  title: string
  body: string
  /** "/property/{id}#contactar" */
  returnTo: string
  /**
   * GAP-03: 'publish' when PUBLICAR opened it (D16) — no terms line, and a
   * finished account goes on to `returnTo` (Publicar) instead of staying.
   * Absent: the contact gate.
   */
  purpose?: 'contact' | 'publish'
}

/** How the window last closed: dismissed, left for the email sign-in page, signed in and
 *  staying, or signed in and sent through the account steps. */
export type EntrarClose = 'dismissed' | 'left' | 'signed-in' | 'steps'

/** DISC-11: whether the Entrar window is open over the current page. */
export const useEntrarStore = create<{
  isOpen: boolean
  contact: EntrarContact | null
  lastClose: EntrarClose | null
  openEntrar: (contact?: EntrarContact) => void
  closeEntrar: (how?: EntrarClose) => void
}>((set) => ({
  isOpen: false,
  contact: null,
  lastClose: null,
  openEntrar: (contact) => set({ isOpen: true, contact: contact ?? null, lastClose: null }),
  closeEntrar: (how = 'dismissed') => set({ isOpen: false, contact: null, lastClose: how }),
}))
