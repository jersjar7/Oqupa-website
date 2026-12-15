// ACC-13 (03 §2.2 "sin asesor"): a company listing nobody attends yet stays on
// the map, but the page shows one line where the contact button would be.
import { describe, it, expect } from 'vitest'
import { choosingLine } from '../listingPageWords'

describe('choosingLine', () => {
  it('a company listing with nobody in charge: the inmobiliaria is choosing', () => {
    expect(choosingLine({ inmId: 'inm1', representationUid: null, ownerDisplayName: 'Sol del Norte' }))
      .toBe('Sol del Norte está eligiendo quién te atiende')
    expect(choosingLine({ inmId: 'inm1', representationUid: null, ownerDisplayName: ' ' }))
      .toBe('La inmobiliaria está eligiendo quién te atiende')
  })
  it('someone in charge, unknown, or a personal listing: nothing', () => {
    expect(choosingLine({ inmId: 'inm1', representationUid: 'u1', ownerDisplayName: 'Sol del Norte' })).toBeNull()
    expect(choosingLine({ inmId: 'inm1', representationUid: undefined, ownerDisplayName: 'Sol del Norte' })).toBeNull()
    expect(choosingLine({ inmId: undefined, representationUid: null, ownerDisplayName: 'Ana' })).toBeNull()
  })
})
