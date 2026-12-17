// PUB-21 — «La casa ya está en Oqupa» on the website (concept D4 w-pubdup,
// phone m-w-pubdup; LST-02, ADR-094). The plain rules, kept out of the
// screen so each has its test.
//
// The flow: on SIGUIENTE at Ubicación, the draft goes to the server's
// `house.findMatches` (functions/lib/gateway/commands/house.js). When a house
// matches and some of her photos are already in it, D4 asks: ES LA MISMA:
// CAMBIAR FOTOS (joining needs her own photos), «Es otra casa · lo
// revisamos», or ATRÁS. Her choice is kept with the draft and sent once the
// listing is published (`house.join` / `house.notSame`); the server checks
// everything again on the stored listing.
//
// Only what the website concept draws is built: a match WITHOUT her photos
// (the app's «Esta casa ya está en Oqupa», Sí, ofrecerla también), a house
// her account already offers, «Soy el dueño» and «Cómo funciona una casa
// compartida» have no web screen yet (build-plan missing-designs.md), so
// those cases publish exactly as today.
import type { Currency } from '@/types/enums'
import { formatSavedNumber } from '@/lib/groupedNumber'
import { CURRENCY_WORD, type Deal } from '../wizardModel'

/** The server's switch (functions/lib/houses.js CAPABILITY). Off on production. */
export const SHARED_HOUSES_SWITCH = 'sharedHouses'

export type MatchReason = 'fotos' | 'lugar' | 'metros'
const REASONS: readonly MatchReason[] = ['fotos', 'lugar', 'metros']

export interface Money { amount: number; currency: Currency }
export interface SideOffers { onPinCount: number; minPrice: Money | null }

/** One house the server says this draft may be (house.findMatches). Never a point, a name or a person's id. */
export interface HouseMatch {
  houseId: string
  /** The house's first photo (an R2 key). */
  leadPhoto: string | null
  distrito: string | null
  reasons: MatchReason[]
  offers: { venta: SideOffers | null; alquiler: SideOffers | null }
  /** Her account already offers it ("Ya la ofreces"). */
  yours: boolean
}

/** Her answer on D4, kept with the draft until the listing is published. */
export interface SharedHouseChoice {
  houseId: string
  /** ES LA MISMA (house.join) or ES OTRA CASA (house.notSame). */
  choice: 'join' | 'notSame'
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/

function money(v: unknown): Money | null {
  if (!isPlain(v)) return null
  const { amount, currency } = v
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null
  if (currency !== 'USD' && currency !== 'PEN') return null
  return { amount, currency }
}

function side(v: unknown): SideOffers | null {
  if (!isPlain(v) || typeof v.onPinCount !== 'number' || !Number.isInteger(v.onPinCount) || v.onPinCount < 1) return null
  return { onPinCount: v.onPinCount, minPrice: money(v.minPrice) }
}

/** The server's answer, read defensively: anything malformed is no match. */
export function parseMatches(raw: unknown): HouseMatch[] {
  if (!isPlain(raw) || !Array.isArray(raw.matches)) return []
  const out: HouseMatch[] = []
  for (const m of raw.matches) {
    if (!isPlain(m) || typeof m.houseId !== 'string' || !ID_RE.test(m.houseId)) continue
    const reasons = Array.isArray(m.reasons) ? REASONS.filter((r) => (m.reasons as unknown[]).includes(r)) : []
    const offers = isPlain(m.offers) ? m.offers : {}
    out.push({
      houseId: m.houseId,
      leadPhoto: safeImageKey(m.leadPhoto),
      distrito: typeof m.distrito === 'string' && m.distrito ? m.distrito : null,
      reasons,
      offers: { venta: side(offers.venta), alquiler: side(offers.alquiler) },
      yours: m.yours === true,
    })
  }
  return out
}

/**
 * After Ubicación: the match D4 shows, or null to go on to Paso 4; and the
 * choice to keep with the draft.
 */
export function nextAfterUbicacion(
  matches: HouseMatch[],
  choice: SharedHouseChoice | null,
): { show: HouseMatch | null; choice: SharedHouseChoice | null } {
  const usable = matches.filter((m) => !m.yours)
  if (choice) {
    const m = usable.find((x) => x.houseId === choice.houseId)
    if (m) {
      // "Es la misma" needs her own photos: while one still matches, D4 again.
      if (choice.choice === 'join' && m.reasons.includes('fotos')) return { show: m, choice }
      return { show: null, choice }
    }
  }
  const withPhotos = usable.find((m) => m.reasons.includes('fotos'))
  return { show: withPhotos ?? null, choice: null }
}

// --- Photos: the server's own rule (functions/lib/houses.js), so D4 can mark
// which of her photos are already in the house. ---------------------------------

const B83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~'
const MAX_PHOTO_HASHES = 20
const PHOTO_DC_MAX = 16
const PHOTO_AC_SHARE = 0.8
const PHOTO_MIN_AC = 9

interface Decoded { nx: number; ny: number; dc: number[]; ac: number[] }

function decode83(s: string): number | null {
  let v = 0
  for (const c of s) {
    const i = B83.indexOf(c)
    if (i < 0) return null
    v = v * 83 + i
  }
  return v
}

function decodeBlurHash(hash: unknown): Decoded | null {
  if (typeof hash !== 'string' || hash.length < 6) return null
  const size = decode83(hash[0]!)
  if (size === null) return null
  const nx = (size % 9) + 1
  const ny = Math.floor(size / 9) + 1
  if (hash.length !== 4 + 2 * nx * ny) return null
  const dc = decode83(hash.slice(2, 6))
  if (dc === null) return null
  const ac: number[] = []
  for (let i = 1; i < nx * ny; i += 1) {
    const v = decode83(hash.slice(4 + 2 * i, 6 + 2 * i))
    if (v === null || v >= 19 * 19 * 19) return null
    ac.push(Math.floor(v / (19 * 19)), Math.floor(v / 19) % 19, v % 19)
  }
  return { nx, ny, dc: [dc >> 16, (dc >> 8) & 255, dc & 255], ac }
}

function samePhoto(a: Decoded, b: Decoded): boolean {
  if (a.nx !== b.nx || a.ny !== b.ny || a.ac.length < PHOTO_MIN_AC) return false
  if (a.dc.some((c, i) => Math.abs(c - b.dc[i]!) > PHOTO_DC_MAX)) return false
  const close = a.ac.filter((c, i) => Math.abs(c - b.ac[i]!) <= 1).length
  return close / a.ac.length >= PHOTO_AC_SHARE
}

/** The positions of her photos that are (nearly) the same picture as one of the house's. */
export function matchingPhotos(mine: string[], house: string[]): number[] {
  const theirs = house.slice(0, MAX_PHOTO_HASHES).map(decodeBlurHash).filter((d): d is Decoded => !!d)
  const out: number[] = []
  mine.forEach((h, i) => {
    const d = decodeBlurHash(h)
    if (d && theirs.some((t) => samePhoto(d, t))) out.push(i)
  })
  return out
}

// --- Words ------------------------------------------------------------------

/** «Coinciden 3 de tus fotos, el lugar y los metros». */
export function reasonsLine(reasons: MatchReason[], photoCount: number): string {
  const parts: string[] = []
  if (reasons.includes('fotos')) {
    parts.push(photoCount === 1 ? 'una de tus fotos' : photoCount > 1 ? `${photoCount} de tus fotos` : 'algunas de tus fotos')
  }
  if (reasons.includes('lugar')) parts.push('el lugar')
  if (reasons.includes('metros')) parts.push('los metros')
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}` : (parts[0] ?? '')
  return `Coinciden ${list}`
}

export interface SideShown { deal: Deal; count: number; minPrice: Money | null }

/** The side the card shows: hers when the house has it, else the other. */
export function sideShown(m: HouseMatch, deal: Deal | null): SideShown | null {
  const order: Deal[] = deal === 'alquiler' ? ['alquiler', 'venta'] : ['venta', 'alquiler']
  for (const d of order) {
    const s = m.offers[d]
    if (s) return { deal: d, count: s.onPinCount, minPrice: s.minPrice }
  }
  return null
}

const moneyText = (m: Money) => `${CURRENCY_WORD[m.currency]} ${formatSavedNumber(m.amount)}`

/** «Desde US$ 182,000» when several offer it; the one price when only one does. */
export function priceLine(s: SideShown): string | null {
  if (!s.minPrice) return null
  return s.count > 1 ? `Desde ${moneyText(s.minPrice)}` : moneyText(s.minPrice)
}

const IMAGE_KEY_RE = /^(property-photos|user-photos)\/[A-Za-z0-9._/-]{1,300}$/
const LEGACY_IMAGE_RE = /^https:\/\/firebasestorage\.googleapis\.com\/[^\s"'<>]{1,1000}$/

/** An image key from a public document, or null: only our own photo keys
 *  (or a legacy Firebase Storage link) ever reach the image CDN. */
export function safeImageKey(k: unknown): string | null {
  if (typeof k !== 'string' || !k) return null
  if (LEGACY_IMAGE_RE.test(k)) return k
  if (!IMAGE_KEY_RE.test(k) || k.split('/').includes('..')) return null
  return k
}

// --- Así se verá ---------------------------------------------------------------

export interface OfferRow {
  listingId: string
  /** The inmobiliaria or the asesor by name (both public, as D4 draws); a private owner only as "Dueño directo". */
  name: string
  company: boolean
  photoKey: string | null
  price: string | null
}

export interface HouseView {
  /** The lead offer's photo BlurHashes: what the server matched her photos against. */
  leadPhotoHashes: string[]
  bedrooms: number | null
  areaM2: number | null
  /** Her side's offers on the pin, newest first. */
  rows: OfferRow[]
}

const MAX_ROWS = 5

function offerRow(listingId: string, l: Record<string, unknown>, price: Money | null): OfferRow {
  const shown = typeof l.ownerDisplayName === 'string' ? l.ownerDisplayName.trim() : ''
  const priceText = price ? moneyText(price) : null
  if (typeof l.inmId === 'string' && l.inmId) {
    return { listingId, name: shown || 'Inmobiliaria', company: true, photoKey: null, price: priceText }
  }
  if (l.role === 'realtor') {
    const photo = safeImageKey(l.ownerPhotoKey)
    return { listingId, name: shown || 'Asesor', company: false, photoKey: photo, price: priceText }
  }
  return { listingId, name: 'Dueño directo', company: false, photoKey: null, price: priceText }
}

/** What D4 shows of a house, from its public documents. Anything unreadable is left out. */
export function houseViewFrom({ house, lead, leadProperty, offerListings, deal }: {
  house: unknown
  lead: unknown
  leadProperty: unknown
  offerListings: Record<string, unknown>
  deal: Deal
}): HouseView {
  const offers = isPlain(house) && isPlain(house.offers) ? house.offers : {}
  const rows = Object.entries(offers)
    .filter(([, o]) => isPlain(o) && o.onPin === true && o.operationType === deal)
    .sort(([, a], [, b]) => Number((b as Record<string, unknown>).publishedAt ?? 0) - Number((a as Record<string, unknown>).publishedAt ?? 0))
    .flatMap(([id, o]) => {
      const l = offerListings[id]
      return isPlain(l) ? [offerRow(id, l, money((o as Record<string, unknown>).price))] : []
    })
    .slice(0, MAX_ROWS)
  const media = isPlain(lead) && isPlain(lead.media) ? lead.media : {}
  const hashes = Array.isArray(media.photoBlurHashes) ? media.photoBlurHashes.filter((h): h is string => typeof h === 'string') : []
  const specs = isPlain(leadProperty) && isPlain(leadProperty.specs) ? leadProperty.specs : {}
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
  return {
    leadPhotoHashes: hashes.slice(0, MAX_PHOTO_HASHES),
    bedrooms: num(specs.bedroomCount),
    areaM2: num(specs.totalAreaInSquareMeters),
    rows,
  }
}
