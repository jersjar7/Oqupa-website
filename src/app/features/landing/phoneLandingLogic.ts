// LAND-M — the pure rules of the phone landing (concept Batch R, L137–L157; Jerson's phone
// mock): who sees the hero, how the hero moves on, and what the card under the map shows.
// The page only arranges them.
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import { findDistrict } from '@/lib/map/peruGeography'
import { explorarTile } from '@/lib/map/explorar'
import { formatShortPrice } from '@/lib/formatters'
import { CURRENCY_SYMBOLS } from '@/types/enums'
import type { ListingWithProperty } from '@/types/explore'

// ------------------------------------------------------------ who sees the hero

export const HERO_SEEN_KEY = 'oqupa-landing-hero-seen'
export const HERO_MS = 4500
export const SWIPE_PX = 60

type ReadStore = Pick<Storage, 'getItem'>
type WriteStore = Pick<Storage, 'setItem'>

const OUTSIDE_PARAMS = ['fbclid', 'gclid', 'ttclid', 'msclkid', 'campaign', 'c', 'ref', 'propiedad', 'listing']

/** A link from outside: an ad (utm_… or a campaign parameter) or a shared house. It lands on the map. */
export function isDirectLanding(search: string): boolean {
  const p = new URLSearchParams(search)
  for (const key of p.keys()) {
    if (key.toLowerCase().startsWith('utm_') || OUTSIDE_PARAMS.includes(key.toLowerCase())) return true
  }
  return false
}

const safeStore = (): Storage | undefined => {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage } catch { return undefined }
}

/** The hero shows on the very first visit to the plain address, and only then. */
export function heroShouldShow(search: string, storage: ReadStore | undefined = safeStore()): boolean {
  if (isDirectLanding(search)) return false
  try { return storage?.getItem(HERO_SEEN_KEY) !== '1' } catch { return true }
}

export function markHeroSeen(storage: WriteStore | undefined = safeStore()): void {
  try { storage?.setItem(HERO_SEEN_KEY, '1') } catch { /* private window: it simply shows again */ }
}

// ------------------------------------------------------------- the hero's clock

export type HeroState =
  | { phase: 'counting'; remaining: number; since: number }
  | { phase: 'paused'; remaining: number }
  | { phase: 'done'; remaining: 0 }

export type HeroEvent =
  | { type: 'tap' }
  | { type: 'hold' }
  | { type: 'release' }
  | { type: 'cue' }
  | { type: 'tick' }
  /** `dy` = how far the finger has moved UP (start Y minus current Y). */
  | { type: 'swipe'; dy: number }

export const heroStart = (now: number): HeroState => ({ phase: 'counting', remaining: HERO_MS, since: now })

export const heroRemaining = (s: HeroState, now: number): number =>
  s.phase === 'counting' ? Math.max(0, s.remaining - (now - s.since)) : s.remaining

const DONE: HeroState = { phase: 'done', remaining: 0 }

/** A tap does nothing; the button, a swipe up of 60 px or the 4.5 s clock move on; a held finger pauses the clock. */
export function heroReduce(s: HeroState, e: HeroEvent, now: number): HeroState {
  if (s.phase === 'done') return s
  switch (e.type) {
    case 'cue': return DONE
    case 'swipe': return e.dy >= SWIPE_PX ? DONE : s
    case 'tick': return s.phase === 'counting' && heroRemaining(s, now) <= 0 ? DONE : s
    case 'hold': return s.phase === 'counting' ? { phase: 'paused', remaining: heroRemaining(s, now) } : s
    case 'release': return s.phase === 'paused' ? { phase: 'counting', remaining: s.remaining, since: now } : s
    default: return s
  }
}

// -------------------------------------------------- the map, its chips and the card

export type MapFilter = 'all' | 'sale' | 'rent'
export const SLOT_EMPTY_TEXT = 'Toca un precio en el mapa para ver la propiedad'

export const filterItems = (items: readonly ListingWithProperty[], f: MapFilter): ListingWithProperty[] =>
  f === 'all' ? [...items] : items.filter((i) => (f === 'rent') === (i.listing.operationType === 'alquiler'))

export interface SlotState { selectedId: string | null }
export type SlotEvent = { type: 'pick'; id: string } | { type: 'filter' }

export const slotReduce = (_s: SlotState, e: SlotEvent): SlotState => (e.type === 'pick' ? { selectedId: e.id } : { selectedId: null })

/** The chosen house, if it is still on the map after the chip. */
export function slotItem(items: readonly ListingWithProperty[], s: SlotState, f: MapFilter): ListingWithProperty | null {
  if (!s.selectedId) return null
  return filterItems(items, f).find((i) => i.listing.id === s.selectedId) ?? null
}

/** What the card shows: the price, «Tipo · Distrito», the photo, where VER goes. */
export function slotCard(item: ListingWithProperty): { href: string; price: string; line: string; photo?: string; photoRef?: string } {
  const tile = explorarTile(item)
  const loc = item.property.location
  const district = findDistrict(loc.distrito, loc.provincia)?.distrito ?? (loc.distrito ?? '').trim()
  const type = PROPERTY_TYPE_LABELS[item.property.propertyType as keyof typeof PROPERTY_TYPE_LABELS] ?? tile.typeLabel
  return { href: tile.href, price: tile.price, line: district ? `${type} · ${district}` : type, photo: tile.photoUrl, photoRef: tile.photoRef }
}

/** The sideways row: three houses (the ones with a photo first), following the chip. */
export function rowOfThree(items: readonly ListingWithProperty[], f: MapFilter): ListingWithProperty[] {
  const list = filterItems(items, f)
  const has = (i: ListingWithProperty) => Boolean(i.property.media?.photoKeys?.length || i.property.media?.propertyPhotoUrls?.length)
  return [...list.filter(has), ...list.filter((i) => !has(i))].slice(0, 3)
}

/** The words on a price pin: «US$ 245 mil» to buy, «S/. 1,850» to rent (the card says the period). */
export function pinPrice({ listing, property, house }: ListingWithProperty): string {
  const { amount, currency } = house?.minPrice ?? listing.price
  if (property.operationType !== 'alquiler') return formatShortPrice(amount, currency)
  return `${CURRENCY_SYMBOLS[currency]} ${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`
}

/**
 * The pins to draw on a small map: the chosen one first, then each pin that does not sit on top of
 * one already kept (`w` × `h` px around it). Keeps a crowded neighbourhood readable.
 */
export function declutter(points: readonly { id: string; x: number; y: number }[], size: { w: number; h: number }, keepId: string | null = null): Set<string> {
  const kept: { x: number; y: number }[] = []
  const shown = new Set<string>()
  const clear = (p: { x: number; y: number }) => kept.every((k) => Math.abs(k.x - p.x) >= size.w || Math.abs(k.y - p.y) >= size.h)
  const chosen = keepId ? points.find((p) => p.id === keepId) : undefined
  if (chosen) { kept.push(chosen); shown.add(chosen.id) }
  for (const p of points) {
    if (p.id === keepId || !clear(p)) continue
    kept.push(p)
    shown.add(p.id)
  }
  return shown
}
