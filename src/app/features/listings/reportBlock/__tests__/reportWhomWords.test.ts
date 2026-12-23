import { describe, it, expect } from 'vitest'
import { REPORT_REASONS } from '@/lib/reportReasons'
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'
import { DRAWN_REASONS, whomOptionsOf } from '../reportWhomWords'

const asesor = (name: string): Offerer => ({ kind: 'asesor', name, photoKey: null, handledBy: null })
const direct: Offerer = { kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: null }
const L = (id: string, ownerId: string) => ({ id, ownerId, ownerDisplayName: null })

describe('the five drawn reasons (w-report)', () => {
  it('are the five of the drawing, in order', () => {
    expect(DRAWN_REASONS.map((r) => r.label)).toEqual([
      'Ya se vendió o alquiló',
      'El precio o los datos son falsos',
      'Las fotos no son de esta propiedad',
      'Me pidieron dinero por adelantado',
      'Otro motivo',
    ])
  })
  it('each goes to the server as a wording it already knows (anything else becomes «other»)', () => {
    for (const r of DRAWN_REASONS) expect(REPORT_REASONS).toContain(r.stored)
  })
})

describe('whomOptionsOf', () => {
  it('lists the offers except the reporter\'s own, newest first as given', () => {
    const out = whomOptionsOf([
      { listing: L('L1', 'lucia'), offerer: asesor('Lucía Paredes') },
      { listing: L('L2', 'me'), offerer: asesor('Yo') },
      { listing: L('L3', 'rosa'), offerer: direct },
    ], 'me')
    expect(out.map((o) => [o.listingId, o.label])).toEqual([['L1', 'Lucía Paredes'], ['L3', 'Dueño directo']])
  })
  it('tells two private owners apart without naming them', () => {
    const out = whomOptionsOf([
      { listing: L('L1', 'a'), offerer: direct },
      { listing: L('L2', 'b'), offerer: direct },
    ], null)
    expect(out.map((o) => o.label)).toEqual(['Dueño directo', 'Dueño directo 2'])
  })
  it('never lists the same offer twice', () => {
    const l = L('L1', 'a')
    expect(whomOptionsOf([{ listing: l, offerer: direct }, { listing: l, offerer: direct }], null)).toHaveLength(1)
  })
})
