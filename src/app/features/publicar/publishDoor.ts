// GAP-03 — what PUBLICAR does on the website (concept batch B, D16–D17):
//   - a visitor: the one Entrar window with the app's words, «Entra para
//     publicar» / «Publicar es gratis. Solo confirma tu celular.», no terms
//     line, and Publicar's Paso 1 after signing in (w-pubgate, m-w-pubgate);
//   - someone with a half-made draft: «Tienes un borrador» first, SEGUIR
//     DONDE QUEDÉ or «Empezar otra» (w-pubresume);
//   - anyone else, or with the switches off: exactly as before.
// The gate needs `publishWizard` (Publicar) and `webAccount` (the Entrar
// window); the draft question needs `publishWizard`. Both off on production.
import { useCallback } from 'react'
import { create } from 'zustand'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { getDraftAccount, useListingFormStore, type ListingFormData } from '@/stores/listingFormStore'
import { useEntrarStore, type EntrarContact } from '@/app/features/entrar/entrarStore'
import { WEB_ACCOUNT_SWITCH } from '@/app/features/entrar/webAccount'
import { PUBLICAR_SWITCH, STEP_COUNT, TYPE_WORD, hasDraft } from './wizardModel'

export const PUBLICAR_PATH = '/publicar'

/** D16: the Entrar window's words when PUBLICAR opens it. */
export const PUBLISH_GATE: EntrarContact = {
  title: 'Entra para publicar',
  body: 'Publicar es gratis. Solo confirma tu celular.',
  returnTo: PUBLICAR_PATH,
  purpose: 'publish',
}

export type PublishDoorAction = 'gate' | 'resume' | 'as-before'

export function publishDoorAction(o: {
  wizardOn: boolean
  webAccountOn: boolean
  signedIn: boolean
  hasDraft: boolean
}): PublishDoorAction {
  if (!o.wizardOn) return 'as-before'
  if (!o.signedIn) return o.webAccountOn ? 'gate' : 'as-before'
  return o.hasDraft ? 'resume' : 'as-before'
}

export interface DraftSummary {
  /** «Casa en Castilla» */
  title: string
  step: number
  /** «Vas en el paso 2 de 4» */
  line: string
  publishId: string
}

/** D17's card for the draft kept in this browser, or null when there is none to ask about. */
export function draftSummary(s: {
  step: number
  data: ListingFormData
  isEditMode: boolean
  publishedListingId: string | null
  publishId: string
}): DraftSummary | null {
  if (s.isEditMode || s.publishedListingId || !hasDraft(s.data, s.step)) return null
  const step = Math.min(Math.max(s.step, 1), STEP_COUNT)
  const type = s.data.propertyType ? TYPE_WORD[s.data.propertyType] : null
  const where = s.data.distrito.trim()
  const title = type ? (where ? `${type} en ${where}` : type) : where ? `Propiedad en ${where}` : 'Propiedad'
  return { title, step, line: `Vas en el paso ${step} de ${STEP_COUNT}`, publishId: s.publishId }
}

// The answer is asked once per draft and tab: a refresh, or Atrás inside
// Publicar, never asks again. Storage that cannot be used asks again, harmlessly.
const ANSWERED_KEY = 'oqupa.publicar.draftAnswered'

export function markDraftAnswered(publishId: string): void {
  try {
    sessionStorage.setItem(ANSWERED_KEY, publishId)
  } catch {
    // Private mode: asked again next time.
  }
}

/** Leaving Publicar: the next PUBLICAR asks again. */
export function clearDraftAnswered(): void {
  try {
    sessionStorage.removeItem(ANSWERED_KEY)
  } catch {
    // Nothing kept, nothing to clear.
  }
}

export function draftAnswered(publishId: string): boolean {
  try {
    return sessionStorage.getItem(ANSWERED_KEY) === publishId
  } catch {
    return false
  }
}

/** D17 over the page PUBLICAR was pressed on. */
export const usePublishResumeStore = create<{ open: boolean; show: () => void; hide: () => void }>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}))

/**
 * The click handler for a PUBLICAR link, given whether someone is signed in
 * (left out: the account the sign-in watcher told the draft store, so a link
 * needs no Firebase of its own). Returns true when it took over (the gate or
 * the draft question opened); false leaves the link to do what it did.
 */
export function usePublishDoor(): (e: { preventDefault: () => void }, signedIn?: boolean) => boolean {
  const wizardOn = useCapabilitySwitch(PUBLICAR_SWITCH)
  const webAccountOn = useCapabilitySwitch(WEB_ACCOUNT_SWITCH)
  return useCallback((e, signedInArg) => {
    const signedIn = signedInArg ?? getDraftAccount() !== null
    const draft = draftSummary(useListingFormStore.getState())
    // PUBLICAR always asks about a draft; the answer then holds inside Publicar.
    const action = publishDoorAction({ wizardOn, webAccountOn, signedIn, hasDraft: draft !== null })
    if (action === 'as-before') return false
    e.preventDefault()
    if (action === 'gate') useEntrarStore.getState().openEntrar(PUBLISH_GATE)
    else usePublishResumeStore.getState().show()
    return true
  }, [wizardOn, webAccountOn])
}
