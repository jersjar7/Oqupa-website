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
   * ONB-02b: 'save' when a guest's ♡ opened it (C61 · w-saveguest) — no
   * terms line, no contact errand, no phone asked; SaveGuestHost saves the
   * house once the window closes with a sign-in.
   * FIX-Q-w-joinpay: 'join' when the email's SUMAR button opened it (F22,
   * «Entra para sumar a un asesor») — like 'publish': no terms line, no contact
   * errand, and signing in goes straight on to `returnTo`.
   * Absent: the contact gate.
   */
  purpose?: 'contact' | 'publish' | 'save' | 'join'
}

/** How the window last closed: dismissed, left for the email sign-in page, signed in and
 *  staying, or signed in and sent through the account steps. */
export type EntrarClose = 'dismissed' | 'left' | 'signed-in' | 'steps'

/**
 * ONB-03: the window opened straight on Crear cuenta — step 1 (the old Crear
 * cuenta page's address, with the address handed over) or step 3, «Revisa tu
 * correo» (the expired confirmation link's ENTRAR, signed in).
 */
export interface EntrarStart {
  /** ONB-04: 'verify-gate' — w-verifygate, Contactar with the email not confirmed. */
  view: 'signup' | 'verify-email' | 'verify-gate'
  email?: string
}

/** DISC-11: whether the Entrar window is open over the current page. */
export const useEntrarStore = create<{
  isOpen: boolean
  contact: EntrarContact | null
  start: EntrarStart | null
  lastClose: EntrarClose | null
  openEntrar: (contact?: EntrarContact) => void
  /** ONB-04: with the contact gate as the opener, so it keeps the listing as the way back. */
  openEntrarAt: (start: EntrarStart, contact?: EntrarContact) => void
  closeEntrar: (how?: EntrarClose) => void
}>((set) => ({
  isOpen: false,
  contact: null,
  start: null,
  lastClose: null,
  openEntrar: (contact) => set({ isOpen: true, contact: contact ?? null, start: null, lastClose: null }),
  openEntrarAt: (start, contact) => set({ isOpen: true, contact: contact ?? null, start, lastClose: null }),
  closeEntrar: (how = 'dismissed') => set({ isOpen: false, contact: null, start: null, lastClose: how }),
}))
