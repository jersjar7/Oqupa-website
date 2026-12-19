// GAP-02 — the words and small rules of the listing's ⋯ menu, Reporte
// enviado (A22 w-x-reportsent) and ¿A quién quieres bloquear? (A23 w-x-block).
import { describe, it, expect } from 'vitest'
import { blockQuestion, blockTargetsOf, listingMapPoint, REPORT_BLOCK_WORDS as W } from '../reportBlockWords'
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'

const asesor = (name: string, photoKey: string | null = null): Offerer => ({ kind: 'asesor', name, photoKey, handledBy: null })
const owner: Offerer = { kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: null }
const offer = (id: string, ownerId: string, offerer: Offerer) => ({ listing: { id, ownerId }, offerer })

describe('the drawn words', () => {
  it('are the drawings\' words, accents included', () => {
    expect(W.thanks).toBe('Gracias, lo revisamos')
    expect(W.willTell).toBe('Te avisamos qué decidimos.')
    expect(W.done).toBe('Listo')
    expect(W.blockTitle).toBe('¿A quién quieres bloquear?')
    expect(W.blockLine).toBe('No verás sus propiedades en oqupa.com ni en la app.')
    expect(W.menu).toEqual({ map: 'Ver en el mapa', report: 'Reportar', block: 'Bloquear usuario' })
  })
})

describe('blockQuestion (A22: «¿Bloquear a Lucía?»)', () => {
  it('names an asesor by the first word of the name', () => {
    expect(blockQuestion(asesor('Lucía Paredes'))).toBe('¿Bloquear a Lucía?')
    expect(blockQuestion(asesor('  Ana   Lucía Ruiz '))).toBe('¿Bloquear a Ana?')
  })
  it('never names a private owner (only «Dueño directo» is public)', () => {
    expect(blockQuestion(owner)).toBe('¿Bloquear a quien la publicó?')
  })
})

describe('blockTargetsOf (A23: everyone who offers the house)', () => {
  it('one row per publisher, in the offers\' order, the same publisher once', () => {
    const t = blockTargetsOf([offer('L1', 'lucia', asesor('Lucía Paredes')), offer('L2', 'ana', asesor('Ana Lucía Ruiz')), offer('L3', 'lucia', asesor('Lucía Paredes')), offer('L4', 'rosa', owner)], { me: 'buyer', blocked: new Set() })
    expect(t.map((x) => x.ownerId)).toEqual(['lucia', 'ana', 'rosa'])
    expect(t[2]!.offerer.name).toBe('Dueño directo')
  })
  it('never offers to block yourself, nor someone already blocked', () => {
    const t = blockTargetsOf([offer('L1', 'lucia', asesor('Lucía Paredes')), offer('L2', 'me', asesor('Yo')), offer('L3', 'ana', asesor('Ana'))], { me: 'me', blocked: new Set(['ana']) })
    expect(t.map((x) => x.ownerId)).toEqual(['lucia'])
  })
  it('skips an offer with no publisher id', () => {
    expect(blockTargetsOf([offer('L1', '', owner)], { me: null, blocked: new Set() })).toEqual([])
  })
  it('keeps what she saw: the shown name, and a photo only when one was shown', () => {
    const [a, b] = blockTargetsOf([offer('L1', 'lucia', asesor('Lucía Paredes', 'user-photos/lucia/1.webp')), offer('L2', 'rosa', owner)], { me: null, blocked: new Set() })
    expect(a!.stored).toEqual({ ownerId: 'lucia', name: 'Lucía Paredes', photoKey: 'user-photos/lucia/1.webp' })
    expect(b!.stored).toEqual({ ownerId: 'rosa', name: 'Dueño directo' })
  })
  it('an asesor with no public name keeps no name (the list then says «Anunciante», never a person called «Asesor»)', () => {
    const [a] = blockTargetsOf([offer('L1', 'x', asesor('Asesor'))], { me: null, blocked: new Set() })
    expect(a!.stored).toEqual({ ownerId: 'x' })
  })
})

describe('listingMapPoint (Ver en el mapa)', () => {
  it('the point the map draws: the public one when the address is hidden', () => {
    expect(listingMapPoint({ displayLatitude: -5.2, displayLongitude: -80.6 }, { location: { latitude: -5.19, longitude: -80.63 } })).toEqual({ lat: -5.2, lng: -80.6 })
    expect(listingMapPoint({}, { location: { latitude: -5.19, longitude: -80.63 } })).toEqual({ lat: -5.19, lng: -80.63 })
  })
  it('no point when the place is unknown (never 0,0 in the ocean, never a crash)', () => {
    expect(listingMapPoint({}, { location: undefined })).toBeNull()
    expect(listingMapPoint({}, {})).toBeNull()
    expect(listingMapPoint({}, { location: { latitude: 0, longitude: 0 } })).toBeNull()
    expect(listingMapPoint({}, { location: { latitude: Number.NaN, longitude: -80 } })).toBeNull()
  })
})
