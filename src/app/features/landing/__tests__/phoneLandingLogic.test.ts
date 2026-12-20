// LAND-M: the phone landing's rules (concept L137-L157): who sees the hero, how the hero
// moves on, and what the card under the map shows.
import { describe, it, expect } from 'vitest'
import {
  HERO_MS, HERO_SEEN_KEY, SWIPE_PX, SLOT_EMPTY_TEXT, isDirectLanding, heroShouldShow, markHeroSeen,
  heroStart, heroReduce, heroRemaining, filterItems, slotReduce, slotItem, slotCard, rowOfThree, pinPrice, declutter,
} from '../phoneLandingLogic'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'

const store = (initial: Record<string, string> = {}) => {
  const m = { ...initial }
  return { m, getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v } }
}

describe('who sees the hero', () => {
  it('a first visit to the plain address does', () => expect(heroShouldShow('', store())).toBe(true))
  it('a returning visitor lands on the map', () => {
    const s = store()
    markHeroSeen(s)
    expect(s.m[HERO_SEEN_KEY]).toBe('1')
    expect(heroShouldShow('', s)).toBe(false)
  })
  it('an ad link (utm_ or a campaign parameter) lands on the map', () => {
    for (const q of ['?utm_source=meta', '?utm_campaign=x&utm_medium=cpc', '?fbclid=abc', '?gclid=1', '?ttclid=2', '?campaign=dic', '?c=meta-dic']) {
      expect(isDirectLanding(q)).toBe(true)
      expect(heroShouldShow(q, store())).toBe(false)
    }
  })
  it('a shared listing link lands on the map', () => {
    expect(isDirectLanding('?utm_source=share&utm_medium=web')).toBe(true)
    expect(isDirectLanding('?propiedad=abc')).toBe(true)
  })
  it('an unrelated parameter does not count as a link from outside', () => {
    expect(isDirectLanding('?foo=bar')).toBe(false)
    expect(isDirectLanding('')).toBe(false)
  })
  it('storage that fails (private window) still shows the hero and never throws', () => {
    const broken = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') } }
    expect(heroShouldShow('', broken)).toBe(true)
    expect(() => markHeroSeen(broken)).not.toThrow()
  })
})

describe('the hero moves on', () => {
  it('after 4.5 seconds, on its own', () => {
    const s0 = heroStart(1000)
    expect(heroReduce(s0, { type: 'tick' }, 1000 + HERO_MS - 1).phase).toBe('counting')
    expect(heroReduce(s0, { type: 'tick' }, 1000 + HERO_MS).phase).toBe('done')
  })
  it('a tap does nothing', () => {
    const s0 = heroStart(0)
    expect(heroReduce(s0, { type: 'tap' }, 100)).toEqual(s0)
    expect(heroReduce(s0, { type: 'tap' }, 99999).phase).toBe('counting')
  })
  it('the button moves on', () => expect(heroReduce(heroStart(0), { type: 'cue' }, 10).phase).toBe('done'))
  it('a swipe up of 60 px moves on, less does not', () => {
    expect(SWIPE_PX).toBe(60)
    expect(heroReduce(heroStart(0), { type: 'swipe', dy: 59 }, 10).phase).toBe('counting')
    expect(heroReduce(heroStart(0), { type: 'swipe', dy: 60 }, 10).phase).toBe('done')
    expect(heroReduce(heroStart(0), { type: 'swipe', dy: -200 }, 10).phase).toBe('counting')
  })
  it('a finger held pauses the countdown, and lifting it carries on where it stopped', () => {
    let s = heroStart(0)
    s = heroReduce(s, { type: 'hold' }, 3000)
    expect(s.phase).toBe('paused')
    expect(heroRemaining(s, 3000)).toBe(1500)
    expect(heroRemaining(s, 60000)).toBe(1500)
    expect(heroReduce(s, { type: 'tick' }, 60000).phase).toBe('paused')
    s = heroReduce(s, { type: 'release' }, 60000)
    expect(s.phase).toBe('counting')
    expect(heroReduce(s, { type: 'tick' }, 60000 + 1499).phase).toBe('counting')
    expect(heroReduce(s, { type: 'tick' }, 60000 + 1500).phase).toBe('done')
  })
  it('a swipe with the finger down (held) still moves on', () => {
    const held = heroReduce(heroStart(0), { type: 'hold' }, 100)
    expect(heroReduce(held, { type: 'swipe', dy: 80 }, 200).phase).toBe('done')
  })
  it('once moved on it stays moved on', () => {
    const done = heroReduce(heroStart(0), { type: 'cue' }, 5)
    for (const type of ['hold', 'release', 'tick', 'tap'] as const) expect(heroReduce(done, { type }, 9999).phase).toBe('done')
  })
})

describe('the card under the map', () => {
  const a = mapListing({ id: 'a', operation: 'venta', amount: 245000, currency: 'USD', type: 'casa', distrito: 'Castilla', photos: 1 })
  const b = mapListing({ id: 'b', operation: 'alquiler', amount: 1850, currency: 'PEN', type: 'departamento', distrito: 'Piura' })
  const c = mapListing({ id: 'c', operation: 'venta', amount: 98000 })
  const d = mapListing({ id: 'd', operation: 'alquiler', amount: 1450, currency: 'PEN' })
  const items = [a, b, c, d]

  it('says what to do before any tap', () => {
    expect(SLOT_EMPTY_TEXT).toBe('Toca un precio en el mapa para ver la propiedad')
    expect(slotItem(items, { selectedId: null }, 'all')).toBeNull()
  })
  it('tapping a pin fills it with that house', () => {
    const s = slotReduce({ selectedId: null }, { type: 'pick', id: 'b' })
    expect(slotItem(items, s, 'all')?.listing.id).toBe('b')
    const card = slotCard(slotItem(items, s, 'all')!)
    expect(card.href).toBe('/property/b')
    expect(card.line).toBe('Departamento · Piura')
    expect(card.price).toMatch(/1,850/)
  })
  it('the card line is «Tipo · Distrito» and the price is the sale price', () => {
    const card = slotCard(a)
    expect(card.line).toBe('Casa · Castilla')
    expect(card.price).toMatch(/245/)
    expect(card.photo).toBeTruthy()
  })
  it('a house with no photo has no photo, not a broken one', () => expect(slotCard(b).photo).toBeUndefined())
  it('changing the chip empties the slot', () => {
    const s = slotReduce({ selectedId: 'b' }, { type: 'filter' })
    expect(s.selectedId).toBeNull()
  })
  it('a chosen house that the chip hides is not shown', () => {
    expect(slotItem(items, { selectedId: 'a' }, 'rent')).toBeNull()
    expect(slotItem(items, { selectedId: 'a' }, 'sale')?.listing.id).toBe('a')
  })
  it('tapping the same pin again keeps it', () => {
    expect(slotReduce({ selectedId: 'a' }, { type: 'pick', id: 'a' }).selectedId).toBe('a')
  })
  it('the chips: Todas, Comprar, Alquilar', () => {
    expect(filterItems(items, 'all').length).toBe(4)
    expect(filterItems(items, 'sale').map((i) => i.listing.id)).toEqual(['a', 'c'])
    expect(filterItems(items, 'rent').map((i) => i.listing.id)).toEqual(['b', 'd'])
  })
  it('the sideways row holds three houses, following the chip', () => {
    expect(rowOfThree(items, 'all').map((i) => i.listing.id)).toEqual(['a', 'b', 'c'])
    expect(rowOfThree(items, 'rent').map((i) => i.listing.id)).toEqual(['b', 'd'])
  })
})

describe('the price on a pin', () => {
  it('a sale is the short form, a rent the full amount without the period', () => {
    expect(pinPrice(mapListing({ operation: 'venta', amount: 245000, currency: 'USD' }))).toBe('US$ 245 mil')
    expect(pinPrice(mapListing({ operation: 'alquiler', amount: 1850, currency: 'PEN' }))).toBe('S/. 1,850')
  })
})

describe('a simple map: pins that would sit on top of each other show once', () => {
  const pts = [{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 110, y: 104 }, { id: 'c', x: 400, y: 300 }, { id: 'd', x: 150, y: 100 }]
  it('keeps the first of any pins that overlap and every pin that stands clear', () => {
    expect([...declutter(pts, { w: 70, h: 34 })].sort()).toEqual(['a', 'c'])
  })
  it('keeps pins that are far enough apart even when near in one direction', () => {
    expect([...declutter([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0, y: 40 }, { id: 'c', x: 80, y: 0 }], { w: 70, h: 34 })].sort()).toEqual(['a', 'b', 'c'])
  })
  it('the chosen pin is always kept, and the ones that overlap it give way', () => {
    expect([...declutter(pts, { w: 70, h: 34 }, 'b')].sort()).toEqual(['b', 'c'])
  })
})
