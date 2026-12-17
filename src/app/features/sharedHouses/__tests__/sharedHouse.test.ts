// DISC-37 — one house, one pin on the website: the pure rules.
import { describe, expect, it } from 'vitest'
import {
  collapseSharedHouses,
  houseIdsWorthReading,
  offerAgo,
  offerCardIds,
  offersPriceRange,
  parseHouse,
  sharedViewOf,
  soldClaimLine,
  type HouseDoc,
} from '../sharedHouse'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { ListingWithProperty } from '@/types/explore'

function onHouse(item: ListingWithProperty, houseId: string, extra: Partial<ListingWithProperty['listing']> = {}): ListingWithProperty {
  return { ...item, listing: { ...item.listing, houseId, ...extra } }
}

function house(o: Partial<HouseDoc> = {}): HouseDoc {
  return {
    id: 'h1',
    status: 'open',
    leadListingId: 'a',
    offers: {
      a: { operationType: 'venta', price: { amount: 185000, currency: 'USD' }, publishedAt: 1000, onPin: true },
      b: { operationType: 'venta', price: { amount: 182000, currency: 'USD' }, publishedAt: 3000, onPin: true },
    },
    summary: {
      venta: { onPinCount: 2, minPrice: { amount: 182000, currency: 'USD' }, anyBoosted: false, newestPublishedAt: 3000 },
      alquiler: null,
    },
    ...o,
  }
}

describe('parseHouse', () => {
  it('reads the public facts of a house document', () => {
    const h = parseHouse('h1', {
      status: 'open',
      leadListingId: 'a',
      offers: { a: { operationType: 'venta', price: { amount: 1, currency: 'USD' }, publishedAt: 5, onPin: true, accountKey: 'u1' } },
      summary: { venta: { onPinCount: 1, minPrice: { amount: 1, currency: 'USD' }, anyBoosted: false, newestPublishedAt: 5 }, alquiler: null },
    })
    expect(h).toEqual({
      id: 'h1',
      status: 'open',
      leadListingId: 'a',
      offers: { a: { operationType: 'venta', price: { amount: 1, currency: 'USD' }, publishedAt: 5, onPin: true } },
      summary: { venta: { onPinCount: 1, minPrice: { amount: 1, currency: 'USD' }, anyBoosted: false, newestPublishedAt: 5 }, alquiler: null },
    })
  })

  it('a malformed document is no house (today\'s page, never a crash)', () => {
    expect(parseHouse('h', null)).toBeNull()
    expect(parseHouse('h', { status: 'open' })).toBeNull()
    expect(parseHouse('h', { status: 'weird', offers: {}, summary: {} })).toBeNull()
  })

  it('drops offers it cannot read and a summary side it cannot read', () => {
    const h = parseHouse('h', {
      status: 'open',
      offers: { ok: { operationType: 'alquiler', price: { amount: 900, currency: 'PEN' }, publishedAt: 1, onPin: true }, bad: 'x', noTime: { operationType: 'venta', onPin: true } },
      summary: { venta: { onPinCount: 'two' }, alquiler: { onPinCount: 1, minPrice: null, anyBoosted: false, newestPublishedAt: 1 } },
    })
    expect(Object.keys(h!.offers)).toEqual(['ok'])
    expect(h!.summary.venta).toBeNull()
    expect(h!.summary.alquiler?.onPinCount).toBe(1)
  })
})

describe('offerCardIds — equal cards, newest first, no favourite', () => {
  it('lists the side\'s offers on the pin, newest first', () => {
    expect(offerCardIds(house(), 'venta')).toEqual(['b', 'a'])
  })

  it('leaves out an offer taken off the pin and the other side', () => {
    const h = house({
      offers: {
        a: { operationType: 'venta', price: null, publishedAt: 1, onPin: true },
        b: { operationType: 'venta', price: null, publishedAt: 2, onPin: false },
        c: { operationType: 'alquiler', price: null, publishedAt: 3, onPin: true },
      },
    })
    expect(offerCardIds(h, 'venta')).toEqual(['a'])
    expect(offerCardIds(h, 'alquiler')).toEqual(['c'])
  })

  it('the same time is in id order, so every reader agrees', () => {
    const h = house({
      offers: {
        z: { operationType: 'venta', price: null, publishedAt: 5, onPin: true },
        m: { operationType: 'venta', price: null, publishedAt: 5, onPin: true },
      },
    })
    expect(offerCardIds(h, 'venta')).toEqual(['m', 'z'])
  })
})

describe('houseIdsWorthReading', () => {
  it('only houses two loaded offers of one side sit on', () => {
    const items = [
      onHouse(mapListing({ id: 'a' }), 'h1'),
      onHouse(mapListing({ id: 'b' }), 'h1'),
      onHouse(mapListing({ id: 'c' }), 'h2'),
      mapListing({ id: 'd' }),
      onHouse(mapListing({ id: 'e', operation: 'alquiler' }), 'h3'),
      onHouse(mapListing({ id: 'f', operation: 'venta' }), 'h3'),
    ]
    expect(houseIdsWorthReading(items)).toEqual(['h1'])
  })
})

describe('collapseSharedHouses — one house, one pin', () => {
  it('two offers on one house become one item that carries the house', () => {
    const a = onHouse(mapListing({ id: 'a', amount: 185000 }), 'h1')
    const b = onHouse(mapListing({ id: 'b', amount: 182000 }), 'h1')
    const c = mapListing({ id: 'c' })
    const out = collapseSharedHouses([c, b, a], new Map([['h1', house()]]))
    expect(out.map((i) => i.listing.id)).toEqual(['c', 'a'])
    expect(out[1]!.house).toEqual({ id: 'h1', count: 2, minPrice: { amount: 182000, currency: 'USD' }, newestAt: 3000 })
    expect(out[0]!.house).toBeUndefined()
  })

  it('the lead stands for the house; a boosted offer wins, so the pin is gold', () => {
    const a = onHouse(mapListing({ id: 'a' }), 'h1')
    const b = onHouse(mapListing({ id: 'b', boosted: true }), 'h1')
    expect(collapseSharedHouses([a, b], new Map([['h1', house()]])).map((i) => i.listing.id)).toEqual(['b'])
    expect(collapseSharedHouses([b, a].map((i) => ({ ...i, listing: { ...i.listing, isBoosted: false } })), new Map([['h1', house()]])).map((i) => i.listing.id)).toEqual(['a'])
  })

  it('without the lead loaded, the newest offer present stands for it', () => {
    const h = house({
      leadListingId: 'gone',
      offers: {
        a: { operationType: 'venta', price: null, publishedAt: 1, onPin: true },
        b: { operationType: 'venta', price: null, publishedAt: 9, onPin: true },
        gone: { operationType: 'venta', price: null, publishedAt: 0, onPin: true },
      },
      summary: { venta: { onPinCount: 3, minPrice: null, anyBoosted: false, newestPublishedAt: 9 }, alquiler: null },
    })
    const out = collapseSharedHouses([onHouse(mapListing({ id: 'a' }), 'h1'), onHouse(mapListing({ id: 'b' }), 'h1')], new Map([['h1', h]]))
    expect(out.map((i) => i.listing.id)).toEqual(['b'])
    expect(out[0]!.house?.count).toBe(3)
  })

  it('one offer of a shared house still shows as that house (the other was filtered out)', () => {
    const out = collapseSharedHouses([onHouse(mapListing({ id: 'a' }), 'h1')], new Map([['h1', house()]]))
    expect(out[0]!.house?.count).toBe(2)
  })

  it('leaves alone: no house read, a house of one, a closed house, an offer off the pin', () => {
    const a = onHouse(mapListing({ id: 'a' }), 'h1')
    expect(collapseSharedHouses([a], new Map())[0]).toBe(a)
    const one = house({ summary: { venta: { onPinCount: 1, minPrice: null, anyBoosted: false, newestPublishedAt: 1 }, alquiler: null } })
    expect(collapseSharedHouses([a], new Map([['h1', one]]))[0]).toBe(a)
    expect(collapseSharedHouses([a], new Map([['h1', house({ status: 'closed' })]]))[0]).toBe(a)
    const off = onHouse(mapListing({ id: 'x' }), 'h1')
    expect(collapseSharedHouses([off], new Map([['h1', house()]]))[0]).toBe(off)
  })

  it('a sale and a rent on one house are two pins', () => {
    const h = house({
      offers: {
        a: { operationType: 'venta', price: null, publishedAt: 1, onPin: true },
        b: { operationType: 'venta', price: null, publishedAt: 2, onPin: true },
        r: { operationType: 'alquiler', price: null, publishedAt: 3, onPin: true },
      },
    })
    const out = collapseSharedHouses(
      [onHouse(mapListing({ id: 'a' }), 'h1'), onHouse(mapListing({ id: 'b' }), 'h1'), onHouse(mapListing({ id: 'r', operation: 'alquiler' }), 'h1')],
      new Map([['h1', h]]),
    )
    expect(out.map((i) => i.listing.id)).toEqual(['a', 'r'])
    expect(out[1]!.house).toBeUndefined()
  })
})

describe('sharedViewOf — what the listing page shows', () => {
  const a = mapListing({ id: 'a' }).listing
  it('an offer on a shared house: «Lo ofrecen N», newest first', () => {
    expect(sharedViewOf({ ...a, houseId: 'h1' }, house())).toEqual({
      side: 'venta', cardIds: ['b', 'a'], minPrice: { amount: 182000, currency: 'USD' }, newestAt: 3000, offerClosed: false,
    })
  })

  it('a closed offer while others still offer it: the line on top, the others as cards', () => {
    const h = house({
      offers: {
        a: { operationType: 'venta', price: null, publishedAt: 1, onPin: false },
        b: { operationType: 'venta', price: null, publishedAt: 2, onPin: true },
        c: { operationType: 'venta', price: null, publishedAt: 3, onPin: true },
      },
    })
    expect(sharedViewOf({ ...a, houseId: 'h1', status: 'sold' }, h)).toMatchObject({ cardIds: ['c', 'b'], offerClosed: true })
  })

  it('nothing shared: no house, a house of one, a closed house, an active offer off the pin', () => {
    expect(sharedViewOf(a, null)).toBeNull()
    expect(sharedViewOf({ ...a, houseId: 'h1' }, house({ id: 'other' }))).toBeNull()
    const one = house({ summary: { venta: { onPinCount: 1, minPrice: null, anyBoosted: false, newestPublishedAt: 1 }, alquiler: null }, offers: { a: { operationType: 'venta', price: null, publishedAt: 1, onPin: true } } })
    expect(sharedViewOf({ ...a, houseId: 'h1' }, one)).toBeNull()
    expect(sharedViewOf({ ...a, houseId: 'h1', status: 'sold' }, house({ status: 'closed' }))).toBeNull()
    expect(sharedViewOf({ ...mapListing({ id: 'x' }).listing, houseId: 'h1' }, house())).toBeNull()
  })
})

describe('words', () => {
  const now = new Date('2026-12-16T12:00:00Z').getTime()
  it('offerAgo: the time on its own line', () => {
    expect(offerAgo(now - 3_600_000, now)).toBe('hoy')
    expect(offerAgo(now - 86_400_000, now)).toBe('ayer')
    expect(offerAgo(now - 2 * 86_400_000, now)).toBe('hace 2 días')
    expect(offerAgo(now - 65 * 86_400_000, now)).toBe('hace 2 meses')
    expect(offerAgo(undefined, now)).toBeNull()
  })

  it('offersPriceRange: «De US$ 182,000 a 185,000»', () => {
    const usd = (amount: number) => ({ amount, currency: 'USD' as const })
    expect(offersPriceRange([usd(185000), usd(182000)], 'venta')).toBe('De US$ 182,000 a 185,000')
    expect(offersPriceRange([usd(182000), usd(182000)], 'venta')).toBe('US$ 182,000')
    expect(offersPriceRange([usd(182000), { amount: 700000, currency: 'PEN' }], 'venta')).toBeNull()
    expect(offersPriceRange([{ amount: 1500, currency: 'PEN' }, { amount: 1800, currency: 'PEN' }], 'alquiler', 'longTerm')).toBe('De S/. 1,500 a 1,800 /mes')
    expect(offersPriceRange([], 'venta')).toBeNull()
  })
})

describe('PUB-21b: «Un anunciante indica que ya se vendió» (A17 w-listing-soldclaim)', () => {
  const ts = (ms: number) => ({ toMillis: () => ms })
  const base = {
    status: 'open',
    offers: {},
    summary: { venta: null, alquiler: null },
  }
  it('keeps when the claim ends and its side — never who claimed it', () => {
    const h = parseHouse('h', { ...base, soldClaim: { at: ts(1), deadline: ts(5000), operationType: 'venta', byListingId: 'x' } })
    expect(h?.soldClaim).toEqual({ deadline: 5000, side: 'venta' })
    expect(parseHouse('h', { ...base, soldClaim: null })?.soldClaim).toBeUndefined()
    expect(parseHouse('h', { ...base, soldClaim: { deadline: 'soon' } })?.soldClaim).toBeUndefined()
  })
  it('the line while the claim runs, on its own side only', () => {
    const h = parseHouse('h', { ...base, soldClaim: { deadline: ts(5000), operationType: 'venta' } })!
    expect(soldClaimLine(h, 'venta', 4000)).toBe('Un anunciante indica que ya se vendió')
    expect(soldClaimLine(h, 'alquiler', 4000)).toBeNull()
    expect(soldClaimLine(h, 'venta', 5000)).toBeNull()
    const rent = parseHouse('h', { ...base, soldClaim: { deadline: ts(5000), operationType: 'alquiler' } })!
    expect(soldClaimLine(rent, 'alquiler', 4000)).toBe('Un anunciante indica que ya se alquiló')
    expect(soldClaimLine({ ...h, status: 'closed' }, 'venta', 4000)).toBeNull()
    expect(soldClaimLine(null, 'venta', 4000)).toBeNull()
  })
})
