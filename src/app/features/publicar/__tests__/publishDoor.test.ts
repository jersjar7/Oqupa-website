// @vitest-environment jsdom
// GAP-03 — what PUBLICAR does: the gate for a visitor (w-pubgate), the
// question for a half-made draft (w-pubresume), or the wizard as before.
import { describe, it, expect, beforeEach } from 'vitest'
import { INITIAL_DATA } from '@/stores/listingFormStore'
import {
  PUBLISH_GATE, publishDoorAction, draftSummary, draftAnswered, markDraftAnswered,
} from '../publishDoor'

const on = { wizardOn: true, webAccountOn: true }

describe('publishDoorAction', () => {
  it('a visitor gets the gate, when both switches are on', () => {
    expect(publishDoorAction({ ...on, signedIn: false, hasDraft: false })).toBe('gate')
  })
  it('a visitor goes the old way with either switch off', () => {
    expect(publishDoorAction({ wizardOn: false, webAccountOn: true, signedIn: false, hasDraft: false })).toBe('as-before')
    expect(publishDoorAction({ wizardOn: true, webAccountOn: false, signedIn: false, hasDraft: false })).toBe('as-before')
  })
  it('signed in with a draft: the question first (the wizard switch alone)', () => {
    expect(publishDoorAction({ wizardOn: true, webAccountOn: false, signedIn: true, hasDraft: true })).toBe('resume')
  })
  it('signed in, no draft, or the wizard off: as before', () => {
    expect(publishDoorAction({ ...on, signedIn: true, hasDraft: false })).toBe('as-before')
    expect(publishDoorAction({ wizardOn: false, webAccountOn: true, signedIn: true, hasDraft: true })).toBe('as-before')
  })
})

describe('the gate words (D16)', () => {
  it('are the app words and come back to Publicar', () => {
    expect(PUBLISH_GATE.title).toBe('Entra para publicar')
    expect(PUBLISH_GATE.body).toBe('Publicar es gratis. Solo confirma tu celular.')
    expect(PUBLISH_GATE.returnTo).toBe('/publicar')
    expect(PUBLISH_GATE.purpose).toBe('publish')
  })
})

describe('draftSummary (D17)', () => {
  const base = { isEditMode: false, publishedListingId: null, publishId: 'p1' }
  it('no draft: null', () => {
    expect(draftSummary({ ...base, step: 1, data: { ...INITIAL_DATA } })).toBeNull()
  })
  it('«Casa en Castilla», «Vas en el paso 2 de 4»', () => {
    const s = draftSummary({ ...base, step: 2, data: { ...INITIAL_DATA, propertyType: 'casa', distrito: 'Castilla' } })
    expect(s).toEqual({ title: 'Casa en Castilla', step: 2, line: 'Vas en el paso 2 de 4', publishId: 'p1' })
  })
  it('a type alone, a place alone, or neither', () => {
    expect(draftSummary({ ...base, step: 2, data: { ...INITIAL_DATA, propertyType: 'departamento' } })?.title).toBe('Departamento')
    expect(draftSummary({ ...base, step: 3, data: { ...INITIAL_DATA, amount: 10, distrito: 'Piura' } })?.title).toBe('Propiedad en Piura')
    expect(draftSummary({ ...base, step: 2, data: { ...INITIAL_DATA } })?.title).toBe('Propiedad')
  })
  it('a five-page draft of the older wizard counts as step 4', () => {
    expect(draftSummary({ ...base, step: 5, data: { ...INITIAL_DATA, amount: 10 } })?.step).toBe(4)
  })
  it('an edit or a draft already published is not a draft', () => {
    const data = { ...INITIAL_DATA, propertyType: 'casa' as const }
    expect(draftSummary({ ...base, step: 2, data, isEditMode: true })).toBeNull()
    expect(draftSummary({ ...base, step: 2, data, publishedListingId: 'l1' })).toBeNull()
  })
})

describe('answered once per draft, in this tab', () => {
  beforeEach(() => sessionStorage.clear())
  it('remembers the answer for that draft only', () => {
    expect(draftAnswered('p1')).toBe(false)
    markDraftAnswered('p1')
    expect(draftAnswered('p1')).toBe(true)
    expect(draftAnswered('p2')).toBe(false)
  })
})
