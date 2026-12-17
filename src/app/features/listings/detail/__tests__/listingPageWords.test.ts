import { describe, it, expect } from 'vitest'
import {
  aboutHeading,
  parkingLabel,
  closedHeadline,
  linkForReading,
  listingShareLink,
  mailtoFor,
  offererOf,
  HANDLED_BY_NOTE,
  answeringAsesorUid,
  priceWithPeriod,
  publicPlace,
  publishedAgo,
  shareMode,
  similarHeading,
  similarHomes,
} from '../listingPageWords'
import type { ListingWithProperty } from '@/types/explore'

const base = { ownerId: 'o1', role: 'owner', ownerDisplayName: 'Rosa Prueba', ownerPhotoKey: 'user-photos/o1/1.webp' }

describe('offererOf — the one offerer the side panel shows', () => {
  it('a private owner is "Dueño directo": no name, no photo (only businesses are public)', () => {
    expect(offererOf(base as never)).toEqual({ kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: null })
  })

  // LST-04: the MVCS number rides with the offerer when the server wrote it.
  it('carries the asesor\'s MVCS number when present, trimmed; never an empty one', () => {
    expect(offererOf({ ...base, role: 'realtor', ownerDisplayName: 'Miguel', asesorMvcs: ' 04821 ' } as never).mvcs).toBe('04821')
    expect(offererOf({ ...base, role: 'realtor', ownerDisplayName: 'Miguel', asesorMvcs: '   ' } as never).mvcs).toBeUndefined()
    expect(offererOf({ ...base, role: 'realtor', ownerDisplayName: 'Miguel' } as never).mvcs).toBeUndefined()
  })

  it('a relative publishing for the owner reads the same', () => {
    expect(offererOf({ ...base, role: 'relative' } as never).name).toBe('Dueño directo')
  })

  it('an asesor who published it is named, with his photo', () => {
    expect(offererOf({ ...base, role: 'realtor', ownerDisplayName: 'Miguel Castro' } as never)).toEqual({
      kind: 'asesor', name: 'Miguel Castro', photoKey: 'user-photos/o1/1.webp', handledBy: null,
    })
  })

  it('an asesor with no saved name still reads as an asesor', () => {
    expect(offererOf({ ...base, role: 'realtor', ownerDisplayName: '  ' } as never).name).toBe('Asesor')
  })

  it('PUB-15/16: an ACCEPTED asesor answers — the panel says so (his name is not public yet)', () => {
    const l = { ...base, assignedRealtorId: 'a1', assignmentStatus: 'accepted' }
    expect(offererOf(l as never).handledBy).toBe('Lo atiende un asesor')
  })

  // ALN-05 (w-listing-agent, concept v3.3): with his public profile, the panel names him.
  it('ALN-05: an accepted asesor with a public name is named: «Lo atiende Miguel Castro, asesor»', () => {
    const l = { ...base, assignedRealtorId: 'a1', assignmentStatus: 'accepted' }
    expect(offererOf(l as never, { asesorName: ' Miguel Castro ' }).handledBy).toBe('Lo atiende Miguel Castro, asesor')
    // No public name (profile off, missing or refused): as before.
    expect(offererOf(l as never, { asesorName: null }).handledBy).toBe('Lo atiende un asesor')
    expect(offererOf(l as never, { asesorName: '   ' }).handledBy).toBe('Lo atiende un asesor')
  })

  it('ALN-05: a name never shows without an accepted asesor', () => {
    const l = { ...base, assignedRealtorId: 'a1', assignmentStatus: 'pending_acceptance' }
    expect(offererOf(l as never, { asesorName: 'Miguel Castro' }).handledBy).toBeNull()
  })

  it('ALN-05: a long or spaced-out name is tidied and capped at 60 characters', () => {
    const l = { ...base, assignedRealtorId: 'a1', assignmentStatus: 'accepted' }
    expect(offererOf(l as never, { asesorName: 'Miguel   \n Castro' }).handledBy).toBe('Lo atiende Miguel Castro, asesor')
    const long = 'A'.repeat(80)
    expect(offererOf(l as never, { asesorName: long }).handledBy).toBe(`Lo atiende ${'A'.repeat(59)}…, asesor`)
  })

  it('ALN-05: the asesor to name is the one the server routes buyers to', () => {
    // representation decides when present (LST-01b), the accepted mirror otherwise.
    expect(answeringAsesorUid({ representationUid: 'r1', assignedRealtorId: 'a1', assignmentStatus: 'accepted' })).toBe('r1')
    expect(answeringAsesorUid({ representationUid: null, assignedRealtorId: 'a1', assignmentStatus: 'accepted' })).toBeNull()
    expect(answeringAsesorUid({ assignedRealtorId: 'a1', assignmentStatus: 'accepted' })).toBe('a1')
    expect(answeringAsesorUid({ assignedRealtorId: 'a1', assignmentStatus: 'pending_acceptance' })).toBeNull()
    expect(answeringAsesorUid({})).toBeNull()
  })

  it('ALN-05: the line under the panel says whom the message reaches', () => {
    expect(HANDLED_BY_NOTE).toBe('Tu mensaje le llega al asesor que eligió el dueño.')
  })

  it('a pending invitation does not: buyers still reach the owner', () => {
    const l = { ...base, assignedRealtorId: 'a1', assignmentStatus: 'pending_acceptance' }
    expect(offererOf(l as never).handledBy).toBeNull()
  })
})

describe('publishedAgo', () => {
  const now = new Date('2026-12-13T15:00:00Z')
  it.each([
    ['2026-12-13T10:00:00Z', 'Publicado hoy'],
    ['2026-12-12T10:00:00Z', 'Publicado ayer'],
    ['2026-12-11T10:00:00Z', 'Publicado hace 2 días'],
    ['2026-11-20T10:00:00Z', 'Publicado hace 23 días'],
    ['2026-10-20T10:00:00Z', 'Publicado hace 1 mes'],
    ['2026-06-01T10:00:00Z', 'Publicado hace 6 meses'],
    ['2025-06-01T10:00:00Z', 'Publicado hace más de un año'],
  ])('%s → %s', (iso, words) => {
    expect(publishedAgo(new Date(iso), now)).toBe(words)
  })

  it('no date, no line', () => {
    expect(publishedAgo(undefined, now)).toBeNull()
  })
})

describe('closedHeadline — Ya se vendió', () => {
  it.each([
    ['sold', 'casa', 'Esta casa ya se vendió'],
    ['rented', 'casa', 'Esta casa ya se alquiló'],
    ['sold', 'departamento', 'Este departamento ya se vendió'],
    ['rented', 'habitacion', 'Este cuarto ya se alquiló'],
    ['sold', 'terreno', 'Este terreno ya se vendió'],
    ['sold', 'oficina', 'Esta oficina ya se vendió'],
    ['rented', 'local', 'Este local ya se alquiló'],
    ['rented', 'hospedaje', 'Este alojamiento ya se alquiló'],
  ])('%s %s → %s', (status, type, words) => {
    expect(closedHeadline(status as never, type)).toBe(words)
  })

  it('an open listing has none', () => {
    expect(closedHeadline('active' as never, 'casa')).toBeNull()
  })
})

function lw(id: string, o: { op?: string; type?: string; lat: number; lng: number; distrito: string; dLat?: number; dLng?: number }): ListingWithProperty {
  return {
    listing: { id, operationType: o.op ?? 'venta', status: 'active', displayLatitude: o.dLat, displayLongitude: o.dLng } as never,
    property: { propertyType: o.type ?? 'casa', location: { latitude: o.lat, longitude: o.lng, distrito: o.distrito } } as never,
  }
}

describe('similarHomes — Parecidas cerca', () => {
  const sold = lw('sold', { lat: -5.19, lng: -80.63, distrito: 'Miraflores' })

  it('same operation only, nearest first, at most 4, never itself', () => {
    const c = [
      sold,
      lw('far', { lat: -5.30, lng: -80.70, distrito: 'Veintiséis de Octubre' }),
      lw('near', { lat: -5.191, lng: -80.631, distrito: 'Miraflores' }),
      lw('rent', { op: 'alquiler', lat: -5.19, lng: -80.63, distrito: 'Miraflores' }),
      lw('mid', { lat: -5.20, lng: -80.62, distrito: 'Castilla' }),
      lw('m2', { lat: -5.21, lng: -80.62, distrito: 'Castilla' }),
      lw('m3', { lat: -5.22, lng: -80.62, distrito: 'Castilla' }),
    ]
    expect(similarHomes(sold, c).map((x) => x.listing.id)).toEqual(['near', 'mid', 'm2', 'm3'])
  })

  it('the same kind of home comes before a nearer different kind', () => {
    const c = [
      lw('lote', { type: 'terreno', lat: -5.19, lng: -80.63, distrito: 'Miraflores' }),
      lw('casa', { lat: -5.25, lng: -80.66, distrito: 'Castilla' }),
    ]
    expect(similarHomes(sold, c).map((x) => x.listing.id)).toEqual(['casa', 'lote'])
  })

  it('a listing that hides its address is placed by its public point, never its real one', () => {
    const c = [
      lw('hidden', { lat: -5.19, lng: -80.63, dLat: -5.40, dLng: -80.90, distrito: 'Piura' }),
      lw('open', { lat: -5.25, lng: -80.66, distrito: 'Castilla' }),
    ]
    expect(similarHomes(sold, c).map((x) => x.listing.id)).toEqual(['open', 'hidden'])
  })
})

describe('similarHeading', () => {
  const at = (d: string) => lw(d, { lat: 0, lng: 0, distrito: d })
  it('names one or two districts, in order of the cards', () => {
    expect(similarHeading([at('Miraflores'), at('Castilla'), at('Miraflores')])).toBe('Parecidas en Miraflores y Castilla')
    expect(similarHeading([at('Castilla')])).toBe('Parecidas en Castilla')
  })
  it('more than two districts: "Parecidas cerca"', () => {
    expect(similarHeading([at('A'), at('B'), at('C')])).toBe('Parecidas cerca')
  })
})

describe('Compartir', () => {
  it('links keep /property/{id} with the destination in the query string (LST-13, AN-03)', () => {
    expect(listingShareLink('https://oqupa.com', 'listing_1', 'whatsapp')).toBe(
      'https://oqupa.com/property/listing_1?utm_source=share&utm_medium=web&utm_content=whatsapp',
    )
    expect(listingShareLink('https://oqupa.com', 'listing_1')).toBe(
      'https://oqupa.com/property/listing_1?utm_source=share&utm_medium=web',
    )
  })

  it('a phone browser with a share sheet uses it; a computer gets the window', () => {
    expect(shareMode({ share: () => Promise.resolve() }, true)).toBe('sheet')
    expect(shareMode({ share: () => Promise.resolve() }, false)).toBe('window')
    expect(shareMode({}, true)).toBe('window')
  })

  it('Correo: a subject and the link in the body', () => {
    expect(mailtoFor('Casa en Castilla', 'https://oqupa.com/property/x')).toBe(
      'mailto:?subject=Casa%20en%20Castilla%20%C2%B7%20Oqupa&body=https%3A%2F%2Foqupa.com%2Fproperty%2Fx',
    )
  })
})

describe('prices and places on the page and its cards', () => {
  it('the price in its own currency, with a rental period', () => {
    expect(priceWithPeriod({ amount: 182000, currency: 'USD' }, 'venta')).toBe('US$ 182,000')
    expect(priceWithPeriod({ amount: 1800, currency: 'PEN' }, 'alquiler', 'longTerm')).toBe('S/. 1,800 /mes')
    expect(priceWithPeriod(undefined, 'alquiler')).toBe('Precio no disponible')
  })
  it('a card never names the street; a hidden address shows the district only', () => {
    const loc = { urbanizacion: 'Urb. Miraflores', distrito: 'Castilla', calle: 'Calle 1' }
    expect(publicPlace(true, loc)).toBe('Urb. Miraflores, Castilla')
    expect(publicPlace(false, loc)).toBe('Castilla')
  })
})

describe('section words', () => {
  it('"Sobre esta casa" / "Sobre este departamento"', () => {
    expect(aboutHeading('casa')).toBe('Sobre esta casa')
    expect(aboutHeading('departamento')).toBe('Sobre este departamento')
    expect(aboutHeading('raro')).toBe('Sobre esta propiedad')
  })
  it('cocheras: none shows nothing', () => {
    expect(parkingLabel(2)).toBe('2 cocheras')
    expect(parkingLabel(1)).toBe('1 cochera')
    expect(parkingLabel(0)).toBeNull()
    expect(parkingLabel(undefined)).toBeNull()
  })
})

describe('linkForReading', () => {
  it('the link as a person reads it: no https://', () => {
    expect(linkForReading('https://oqupa.com/property/x?utm_source=share')).toBe('oqupa.com/property/x?utm_source=share')
  })
})
