// F-06 — what Papelera and the "¿Quitar tu publicación?" window say, in the
// concept's words (report/web.html w-x-delete, w-ia-act-trash,
// w-ia-act-trash-restore).
import { describe, it, expect } from 'vitest'
import {
  closeSuggestion,
  trashFromDoc, isRestorableNow, trashTitle, restoreQuestion, removedLine, dayMonth, purgeLine, quitarBody,
  restoreLine, restoredToast,
} from '../trashDisplay'

const ts = (iso: string) => ({ toMillis: () => Date.parse(iso) })
const NOW = new Date('2026-12-12T15:00:00Z')

const doc = (over: Record<string, unknown> = {}) => ({
  accountKey: 'me',
  state: 'kept',
  restorable: true,
  deletedAt: ts('2026-12-11T22:20:00Z'),
  purgeAt: ts('2027-01-10T22:20:00Z'),
  deletedBy: { kind: 'person', uid: 'me', via: 'web' },
  listing: { price: { amount: 96000, currency: 'USD' } },
  property: { propertyType: 'casa', location: { distrito: 'Castilla' }, media: { photoKeys: ['k1', 'k2'] } },
  ...over,
})

describe('trashFromDoc', () => {
  it('reads the snapshot the server kept', () => {
    const e = trashFromDoc('P1_1', doc())!
    expect(e).toMatchObject({
      id: 'P1_1', propertyType: 'casa', distrito: 'Castilla', photo: 'k1', state: 'kept', restorable: true,
      removedByMe: true, price: { amount: 96000, currency: 'USD' },
    })
    expect(e.deletedAt?.toISOString()).toBe('2026-12-11T22:20:00.000Z')
    expect(e.purgeAt?.toISOString()).toBe('2027-01-10T22:20:00.000Z')
  })

  it('falls back to legacy photo URLs, and copes with a missing property snapshot', () => {
    expect(trashFromDoc('a_1', doc({ property: { propertyType: 'terreno', location: {}, media: { propertyPhotoUrls: ['https://x/1.jpg'] } } }))!.photo)
      .toBe('https://x/1.jpg')
    const bare = trashFromDoc('a_1', doc({ property: null }))!
    expect(bare.propertyType).toBeNull()
    expect(bare.photo).toBeNull()
    expect(trashTitle(bare)).toBe('Publicación')
  })

  it('not an object → null', () => {
    expect(trashFromDoc('a_1', null)).toBeNull()
  })
})

describe('isRestorableNow', () => {
  it('kept, restorable and inside its 30 days → yes', () => {
    expect(isRestorableNow(trashFromDoc('P1_1', doc())!, NOW)).toBe(true)
  })
  it('restored, stripped, past its date or without a date → no', () => {
    expect(isRestorableNow(trashFromDoc('P1_1', doc({ state: 'restored' }))!, NOW)).toBe(false)
    expect(isRestorableNow(trashFromDoc('P1_1', doc({ restorable: false }))!, NOW)).toBe(false)
    expect(isRestorableNow(trashFromDoc('P1_1', doc({ purgeAt: ts('2026-12-12T14:59:00Z') }))!, NOW)).toBe(false)
    expect(isRestorableNow(trashFromDoc('P1_1', doc({ purgeAt: null }))!, NOW)).toBe(false)
  })
})

describe('words', () => {
  it('title: "Casa en Castilla"', () => {
    expect(trashTitle(trashFromDoc('P1_1', doc())!)).toBe('Casa en Castilla')
  })

  it('restore question, with the right article', () => {
    expect(restoreQuestion(trashFromDoc('P1_1', doc())!)).toBe('¿Restaurar la casa en Castilla?')
    expect(restoreQuestion(trashFromDoc('P1_1', doc({ property: { propertyType: 'departamento', location: { distrito: 'Piura' }, media: {} } }))!))
      .toBe('¿Restaurar el departamento en Piura?')
    expect(restoreQuestion(trashFromDoc('P1_1', doc({ property: null }))!)).toBe('¿Restaurar esta publicación?')
  })

  it('who removed it, in the concept\'s words and gender', () => {
    expect(removedLine(trashFromDoc('P1_1', doc())!)).toBe('Quitada por ti')
    expect(removedLine(trashFromDoc('P1_1', doc({ property: { propertyType: 'terreno', location: {}, media: {} } }))!)).toBe('Quitado por ti')
    expect(removedLine(trashFromDoc('P1_1', doc({ deletedBy: { kind: 'person', uid: 'other' } }))!)).toBe('Quitada')
  })

  // IA-28 (concept w-ia-act-trash): an AI's Quitar that the person approved.
  it('an approved Quitar names who asked: "Quitada por ChatGPT · lo aprobaste tú"', () => {
    const asked = (requestedBy: unknown, over: Record<string, unknown> = {}) => trashFromDoc('P1_1', doc({
      deletedBy: { kind: 'person', uid: 'me', via: 'web', confirmationRef: 'apr1', requestedBy }, ...over,
    }))!
    expect(removedLine(asked({ kind: 'ai', provider: 'chatgpt' }))).toBe('Quitada por ChatGPT · lo aprobaste tú')
    expect(removedLine(asked({ kind: 'ai', provider: 'claude' }, { property: { propertyType: 'terreno', location: {}, media: {} } })))
      .toBe('Quitado por Claude · lo aprobaste tú')
    expect(removedLine(asked({ kind: 'ai', provider: null }))).toBe('Quitada por una IA conectada · lo aprobaste tú')
    expect(removedLine(asked({ kind: 'ai', provider: 'Gemini<script>' }))).toBe('Quitada por una IA conectada · lo aprobaste tú')
    expect(removedLine(asked({ kind: 'asistente' }))).toBe('Quitada por tu asistente · lo aprobaste tú')
    // Someone else approved it (never in a personal Papelera today): no "tú".
    expect(removedLine(trashFromDoc('P1_1', doc({
      deletedBy: { kind: 'person', uid: 'other', confirmationRef: 'apr1', requestedBy: { kind: 'ai', provider: 'chatgpt' } },
    }))!)).toBe('Quitada por ChatGPT')
    // A requester with no approval, or an unknown kind, is not believed.
    expect(removedLine(trashFromDoc('P1_1', doc({ deletedBy: { kind: 'person', uid: 'me', requestedBy: { kind: 'ai', provider: 'chatgpt' } } }))!))
      .toBe('Quitada por ti')
    expect(removedLine(asked({ kind: 'team' }))).toBe('Quitada por ti')
  })

  it('dates in Lima: "11 dic", "Hasta el 10 ene"', () => {
    const e = trashFromDoc('P1_1', doc())!
    expect(dayMonth(e.deletedAt!)).toBe('11 dic')
    expect(purgeLine(e)).toBe('Hasta el 10 ene')
  })

  it('the restore line is the concept\'s, agreeing with the type (IA-29)', () => {
    const of = (propertyType: string | null) =>
      trashFromDoc('P1_1', doc({ property: propertyType ? { propertyType, location: {}, media: {} } : null }))!
    expect(restoreLine(of('casa'))).toBe('Vuelve a Mis propiedades desactivada; tú decides cuándo publicarla de nuevo.')
    expect(restoreLine(of('oficina'))).toBe('Vuelve a Mis propiedades desactivada; tú decides cuándo publicarla de nuevo.')
    expect(restoreLine(of(null))).toBe('Vuelve a Mis propiedades desactivada; tú decides cuándo publicarla de nuevo.')
    for (const t of ['departamento', 'terreno', 'local', 'hospedaje', 'habitacion']) {
      expect(restoreLine(of(t))).toBe('Vuelve a Mis propiedades desactivado; tú decides cuándo publicarlo de nuevo.')
    }
  })

  it('the restored toast agrees with the type too (IA-29)', () => {
    expect(restoredToast('casa')).toBe('Volvió a Mis propiedades, desactivada.')
    expect(restoredToast(null)).toBe('Volvió a Mis propiedades, desactivada.')
    expect(restoredToast(undefined)).toBe('Volvió a Mis propiedades, desactivada.')
    expect(restoredToast('departamento')).toBe('Volvió a Mis propiedades, desactivado.')
    expect(restoredToast('terreno')).toBe('Volvió a Mis propiedades, desactivado.')
  })
})

describe('quitarBody', () => {
  it('plain listing: it stops showing', () => {
    expect(quitarBody({ boostLive: false })).toBe('Tu oferta deja de verse en Oqupa.')
  })
  it('a running boost ends and is not returned (ADR-080/081)', () => {
    expect(quitarBody({ boostLive: true })).toBe('Tu oferta deja de verse en Oqupa. Tu destacado termina y no se devuelve.')
  })
})

describe('closeSuggestion (PUB-04b, w-x-delete)', () => {
  it('a casa for sale: «márcala como vendida»', () => {
    expect(closeSuggestion({ isRental: false, propertyType: 'casa' })).toEqual({
      line: 'Si ya se vendió, mejor márcala como vendida.',
      label: 'Marcar como vendida',
    })
  })
  it('a departamento for rent agrees: «márcalo como alquilado»', () => {
    expect(closeSuggestion({ isRental: true, propertyType: 'departamento' })).toEqual({
      line: 'Si ya se alquiló, mejor márcalo como alquilado.',
      label: 'Marcar como alquilado',
    })
  })
})
