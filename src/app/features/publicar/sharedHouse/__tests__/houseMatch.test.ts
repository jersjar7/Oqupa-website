// PUB-21 — «La casa ya está en Oqupa» on the website (concept D4 w-pubdup,
// m-w-pubdup): the plain rules, each with its test.
import { describe, it, expect } from 'vitest'
import {
  SHARED_HOUSES_SWITCH, matchingPhotos, nextAfterUbicacion, parseMatches, priceLine, reasonsLine, sideShown,
  houseViewFrom, safeImageKey, type HouseMatch,
} from '../houseMatch'

// The reference BlurHash examples the server's own test uses
// (functions/__tests__/houses_test.js), and the server's answer for every pair
// (computed with functions/lib/houses.js photosMatch, 2026-12-17).
const HASHES = [
  'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
  'LGF5]+Yk^6#M@-5c,1J5@[or[Q6.',
  'L6PZfSi_.AyE_3t7t7R**0o#DgR4',
  'LKO2?U%2Tw=w]~RBVZRi};RPxuwH',
  'LEHV6nWB2yk8pyo0adR*.7kCMdnk',
  'LEHV6nWB2yk8pyo0adR*.7kCMdOj',
]
const SERVER = [[1, 0, 0, 0, 1, 1], [0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, 1, 0, 0], [1, 0, 0, 0, 1, 1], [1, 0, 0, 0, 1, 1]]

const match = (over: Partial<HouseMatch> = {}): HouseMatch => ({
  houseId: 'h1',
  leadPhoto: 'property-photos/x/1.webp',
  distrito: 'Piura',
  reasons: ['fotos', 'lugar', 'metros'],
  offers: { venta: { onPinCount: 2, minPrice: { amount: 182000, currency: 'USD' } }, alquiler: null },
  yours: false,
  ...over,
})

describe('the shared-house switch', () => {
  it('is the server\'s own switch name', () => {
    expect(SHARED_HOUSES_SWITCH).toBe('sharedHouses')
  })
})

describe('which of her photos are already in the house (the server\'s photo rule)', () => {
  it('agrees with the server on every pair of the reference examples', () => {
    for (let a = 0; a < HASHES.length; a++) {
      for (let b = 0; b < HASHES.length; b++) {
        expect(matchingPhotos([HASHES[a]!], [HASHES[b]!]).length).toBe(SERVER[a]![b])
      }
    }
  })
  it('gives the positions of her matching photos, in her order', () => {
    expect(matchingPhotos([HASHES[1]!, HASHES[0]!, '', HASHES[4]!, HASHES[3]!], [HASHES[0]!, HASHES[2]!])).toEqual([1, 3])
  })
  it('garbage never matches and never throws', () => {
    expect(matchingPhotos(['x', '', '|||||'], ['x', HASHES[0]!])).toEqual([])
    expect(matchingPhotos([HASHES[0]!], [])).toEqual([])
  })
})

describe('the reason line (D4: «Coinciden 3 de tus fotos, el lugar y los metros»)', () => {
  it('as drawn', () => {
    expect(reasonsLine(['fotos', 'lugar', 'metros'], 3)).toBe('Coinciden 3 de tus fotos, el lugar y los metros')
  })
  it('one photo, two reasons, no count', () => {
    expect(reasonsLine(['fotos', 'metros'], 1)).toBe('Coinciden una de tus fotos y los metros')
    expect(reasonsLine(['fotos', 'lugar'], 2)).toBe('Coinciden 2 de tus fotos y el lugar')
    // The house's photos could not be read: the server still said "fotos".
    expect(reasonsLine(['lugar', 'fotos', 'metros'], 0)).toBe('Coinciden algunas de tus fotos, el lugar y los metros')
    expect(reasonsLine(['lugar', 'metros'], 0)).toBe('Coinciden el lugar y los metros')
  })
})

describe('the server\'s answer, read defensively', () => {
  it('keeps well-formed matches only', () => {
    const raw = {
      status: 'ok',
      matches: [
        match(),
        { houseId: 7 },
        { ...match({ houseId: 'h2' }), reasons: ['fotos', 'nope'], offers: null, leadPhoto: 3, distrito: null },
      ],
    }
    const out = parseMatches(raw)
    expect(out.map((m) => m.houseId)).toEqual(['h1', 'h2'])
    expect(out[1]!.reasons).toEqual(['fotos'])
    expect(out[1]!.leadPhoto).toBeNull()
    expect(out[1]!.offers).toEqual({ venta: null, alquiler: null })
  })
  it('a photo key that is not an image key is dropped (no other path on the image CDN)', () => {
    expect(parseMatches({ matches: [match({ leadPhoto: '../admin/x.webp' })] })[0]!.leadPhoto).toBeNull()
    expect(parseMatches({ matches: [match({ leadPhoto: 'property-photos/l1/1-0.webp' })] })[0]!.leadPhoto)
      .toBe('property-photos/l1/1-0.webp')
  })
  it('anything else is no match', () => {
    expect(parseMatches(null)).toEqual([])
    expect(parseMatches({ matches: 'x' })).toEqual([])
  })
})

describe('after Ubicación: show D4, or go on to Paso 4', () => {
  it('no match: Paso 4, no choice kept', () => {
    expect(nextAfterUbicacion([], { houseId: 'h1', choice: 'join' })).toEqual({ show: null, choice: null })
  })
  it('a match with her photos and no choice yet: D4', () => {
    expect(nextAfterUbicacion([match()], null)).toEqual({ show: match(), choice: null })
  })
  it('a match without photos is not drawn on the website: Paso 4, as today', () => {
    expect(nextAfterUbicacion([match({ reasons: ['lugar', 'metros'] })], null)).toEqual({ show: null, choice: null })
  })
  it('a house her account already offers is never shown (VER LA PUBLICACIÓN is not drawn on the web)', () => {
    expect(nextAfterUbicacion([match({ yours: true })], null)).toEqual({ show: null, choice: null })
  })
  it('"Es la misma": once her photos are her own, on to Paso 4 with the choice kept', () => {
    const choice = { houseId: 'h1', choice: 'join' as const }
    expect(nextAfterUbicacion([match({ reasons: ['lugar', 'metros'] })], choice)).toEqual({ show: null, choice })
  })
  it('"Es la misma" but a photo still matches: D4 again', () => {
    const choice = { houseId: 'h1', choice: 'join' as const }
    expect(nextAfterUbicacion([match()], choice)).toEqual({ show: match(), choice })
  })
  it('"Es otra casa": on to Paso 4 with the choice kept', () => {
    const choice = { houseId: 'h1', choice: 'notSame' as const }
    expect(nextAfterUbicacion([match()], choice)).toEqual({ show: null, choice })
  })
  it('the chosen house no longer matches (she moved the pin): the choice goes, another match is asked', () => {
    const choice = { houseId: 'gone', choice: 'join' as const }
    expect(nextAfterUbicacion([match()], choice)).toEqual({ show: match(), choice: null })
  })
})

describe('the house card', () => {
  it('shows her side when the house has it, else the other', () => {
    expect(sideShown(match(), 'venta')).toEqual({ deal: 'venta', count: 2, minPrice: { amount: 182000, currency: 'USD' } })
    expect(sideShown(match(), 'alquiler')).toEqual({ deal: 'venta', count: 2, minPrice: { amount: 182000, currency: 'USD' } })
    expect(sideShown(match({ offers: { venta: null, alquiler: null } }), 'venta')).toBeNull()
  })
  it('«Desde» only when more than one offers it', () => {
    expect(priceLine({ deal: 'venta', count: 2, minPrice: { amount: 182000, currency: 'USD' } })).toBe('Desde US$ 182,000')
    expect(priceLine({ deal: 'alquiler', count: 1, minPrice: { amount: 1400, currency: 'PEN' } })).toBe('S/ 1,400')
    expect(priceLine({ deal: 'venta', count: 3, minPrice: null })).toBeNull()
  })
})

describe('Así se verá (the house\'s offers, and hers)', () => {
  const house = {
    leadListingId: 'l1',
    offers: {
      l1: { operationType: 'venta', price: { amount: 186000, currency: 'USD' }, publishedAt: 100, onPin: true },
      l2: { operationType: 'venta', price: { amount: 182000, currency: 'USD' }, publishedAt: 200, onPin: true },
      l3: { operationType: 'alquiler', price: { amount: 1400, currency: 'PEN' }, publishedAt: 300, onPin: true },
      l4: { operationType: 'venta', price: { amount: 1, currency: 'USD' }, publishedAt: 400, onPin: false },
    },
  }
  const listings = {
    l1: { role: 'owner', ownerDisplayName: 'Ana Privada', media: { photoBlurHashes: [HASHES[0]] }, propertyId: 'p1' },
    l2: { role: 'realtor', inmId: 'casa', ownerDisplayName: 'Casa Piura', ownerPhotoKey: 'k' },
  }
  const property = { specs: { bedroomCount: 4, totalAreaInSquareMeters: 240 } }

  it('her side\'s offers on the pin, newest first; a private owner is Dueño directo, never by name', () => {
    const v = houseViewFrom({ house, lead: listings.l1, leadProperty: property, offerListings: listings, deal: 'venta' })
    expect(v.rows).toEqual([
      { listingId: 'l2', name: 'Casa Piura', company: true, photoKey: null, price: 'US$ 182,000' },
      { listingId: 'l1', name: 'Dueño directo', company: false, photoKey: null, price: 'US$ 186,000' },
    ])
    expect(v.leadPhotoHashes).toEqual([HASHES[0]])
    expect(v.bedrooms).toBe(4)
    expect(v.areaM2).toBe(240)
  })
  it('an asesor offering on her own shows her name; a listing that could not be read is left out', () => {
    const v = houseViewFrom({
      house, lead: null, leadProperty: null,
      offerListings: { l1: { role: 'realtor', ownerDisplayName: 'Mariana Díaz', ownerPhotoKey: 'user-photos/m/1.webp' } },
      deal: 'venta',
    })
    expect(v.rows).toEqual([{ listingId: 'l1', name: 'Mariana Díaz', company: false, photoKey: 'user-photos/m/1.webp', price: 'US$ 186,000' }])
    expect(v.leadPhotoHashes).toEqual([])
    expect(v.bedrooms).toBeNull()
  })
})

describe('image keys from public documents', () => {
  it('accepts property and user photo keys, and legacy Firebase Storage links', () => {
    expect(safeImageKey('property-photos/abc/17-0.webp')).toBe('property-photos/abc/17-0.webp')
    expect(safeImageKey('user-photos/u1/17.webp')).toBe('user-photos/u1/17.webp')
    expect(safeImageKey('https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg')).toBe('https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg')
  })
  it('refuses anything else', () => {
    for (const k of ['', 'property-photos/../x', 'other/x.webp', 'https://evil.example/a.jpg', 'property-photos/a b', 7, null]) {
      expect(safeImageKey(k)).toBeNull()
    }
  })
})
