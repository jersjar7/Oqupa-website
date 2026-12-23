// PUB-21 — the network half of «La casa ya está en Oqupa»: house.findMatches
// before Paso 4, the house's public documents for D4, and house.join /
// house.notSame once the listing is published. All through the command
// gateway (`runCommand`, the same `call` the inmobiliaria screens use).
//
// Nothing here may stop someone publishing: a refusal, a failure, a slow
// answer or an unreadable document is "no match", and the choice after
// publishing never throws (the listing is already live).
import { call } from '@/app/features/inmobiliaria/services/membershipService'
import { generateBlurHash } from '@/lib/blurhash'
import { newIdempotencyKey } from '@/app/features/listings/myListings/listingStatusService'
import type { Deal } from '../wizardModel'
import { houseViewFrom, parseMatches, safeImageKey, sinceLine, yourOfferId, type HouseMatch, type HouseView, type SharedHouseChoice } from './houseMatch'
import { TYPE_WORD } from '../wizardModel'
import { listingStatusTone, listingStatusWord } from '@/lib/listingStatusWord'
import type { PhotoOverlayTone } from '@/app/components/ui/PhotoOverlayBadge'
import type { PropertyType } from '@/types/enums'
import { callOwnerHouse, type OwnerHouseResult } from '@/app/features/sharedHouseOwner/ownerHouseService'

type Send = typeof call

/** How long Ubicación's SIGUIENTE waits for the server before going on. */
export const FIND_TIMEOUT_MS = 8000
/** How long the choice after publishing waits, per try. */
const CHOICE_TIMEOUT_MS = 10_000
const READ_TIMEOUT_MS = 6000

const DOC_ID = /^[A-Za-z0-9_-]{1,128}$/
const MAX_HASHES = 20

function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([
    p.catch(() => fallback),
    new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), ms) }),
  ]).finally(() => clearTimeout(timer))
}

export interface MatchDraft {
  lat: number
  lng: number
  propertyType: string
  totalArea?: number | null
  photoHashes: string[]
  hidesAddress: boolean
}

/** The houses this draft may be (at most 3, the server's order). [] whenever anything goes wrong. */
export async function findHouseMatches({ accountKey, draftId, draft, send = call, timeoutMs = FIND_TIMEOUT_MS }: {
  accountKey: string
  draftId: string
  draft: MatchDraft
  send?: Send
  timeoutMs?: number
}): Promise<HouseMatch[]> {
  const id = DOC_ID.test(draftId) ? draftId : `draft-${newIdempotencyKey().replace(/[^A-Za-z0-9-]/g, '')}`.slice(0, 128)
  const ask = (async () => {
    const out = await send({
      command: 'house.findMatches',
      accountKey,
      target: { kind: 'draft', id },
      args: { draft },
      idempotencyKey: newIdempotencyKey(),
    })
    return out.ok ? parseMatches(out.data) : []
  })()
  return within(ask, timeoutMs, [] as HouseMatch[])
}

/** What the server answered to her choice after publishing (PUB-21b D15 needs the refusal). */
export type HouseChoiceOutcome =
  | { kind: 'applied' }
  | { kind: 'refused'; message: string }
  | { kind: 'lost' }

/**
 * ES LA MISMA / SÍ, OFRECERLA TAMBIÉN (house.join) or ES OTRA CASA
 * (house.notSame) for the listing just published. A lost answer is sent once
 * more with the same key (the gateway answers a replay with the first
 * answer); a refusal is final. Never throws.
 */
export async function sendHouseChoiceOutcome({ accountKey, listingId, choice, send = call }: {
  accountKey: string
  listingId: string
  choice: SharedHouseChoice
  send?: Send
}): Promise<HouseChoiceOutcome> {
  const envelope = {
    // «Sí, soy el dueño» joins the house like ES LA MISMA; the wait for her DNI follows (below).
    command: choice.choice === 'notSame' ? 'house.notSame' : 'house.join',
    accountKey,
    target: { kind: 'listing', id: listingId },
    args: { houseId: choice.houseId },
    idempotencyKey: newIdempotencyKey(),
  }
  const once = (): Promise<HouseChoiceOutcome> => within(
    send(envelope).then((r): HouseChoiceOutcome => (r.ok
      ? { kind: 'applied' }
      : r.thrown ? { kind: 'lost' } : { kind: 'refused', message: typeof r.message === 'string' ? r.message : '' })),
    CHOICE_TIMEOUT_MS,
    { kind: 'lost' } as HouseChoiceOutcome,
  )
  let result = await once()
  if (result.kind === 'lost') result = await once()
  if (result.kind !== 'applied') console.warn('PUB-21: the shared-house choice was not applied for listing', listingId, result.kind)
  // PUB-41: once she is in the house, her offer waits for her DNI (the server turns it to draft for 7 days).
  if (choice.choice === 'owner' && result.kind === 'applied') {
    ownerWaits.set(listingId, within(callOwnerHouse('wait', listingId), CHOICE_TIMEOUT_MS, { ok: false, message: '' } as OwnerHouseResult))
  }
  return result
}

// PUB-41: the answer to «Sí, soy el dueño» for a listing, kept in memory for this tab (Publicada reads it).
const ownerWaits = new Map<string, Promise<OwnerHouseResult>>()

/** The server's answer to her wait for this listing, or null when none was sent from this tab. */
export function ownerWaitFor(listingId: string): Promise<OwnerHouseResult> | null {
  return ownerWaits.get(listingId) ?? null
}

/** True when the server applied her choice. */
export async function sendHouseChoice(args: Parameters<typeof sendHouseChoiceOutcome>[0]): Promise<boolean> {
  return (await sendHouseChoiceOutcome(args)).kind === 'applied'
}

// PUB-21b (D15): the answer to «Es la misma» reaches Publicada, which opens
// before the answer may have come back. Kept in memory for this tab only.
const joinAnswers = new Map<string, Promise<HouseChoiceOutcome>>()

/**
 * Sends her join for a listing and remembers the answer (only joins: a refused
 * «Es otra casa» changes nothing she sees). A republish of the same listing
 * sends it again only when the first was not applied — a second join of a
 * listing already in the house would be refused and read as «No pudimos
 * sumarla».
 */
export function rememberJoin(listingId: string, send: () => Promise<HouseChoiceOutcome>): void {
  const before = joinAnswers.get(listingId)
  joinAnswers.set(listingId, before ? before.then((b) => (b.kind === 'applied' ? b : send())) : send())
}

/** The server's answer to her join for this listing, or null when none was sent from this tab. */
export function joinAnswerFor(listingId: string): Promise<HouseChoiceOutcome> | null {
  return joinAnswers.get(listingId) ?? null
}

/** What D10 / D11 show of her own offer. */
export interface YourOffer {
  listingId: string
  photoKey: string | null
  /** «US$ 185,000» */
  price: string | null
  /** «Casa · Los Ejidos · 4 hab. · 240 m²» */
  facts: string
  status: { word: string; tone: PhotoOverlayTone }
  /** D10 «Tu publicación · desde el 14 dic»; D11 «La atiende Lucía Paredes» (null when nobody can be named). */
  line: string | null
  /** VER LA PUBLICACIÓN opens it only when it is public (active or Reservada). */
  open: boolean
}

/**
 * Her account's offer on a house the server says she already offers. Null
 * when it cannot be read: the wizard then goes on to Paso 4, as before.
 */
export async function readYourOffer(houseId: string, accountKey: string, { company }: { company: boolean }): Promise<YourOffer | null> {
  const read = (async (): Promise<YourOffer | null> => {
    const house = await readDoc('houses', houseId)
    const mine = yourOfferId(house, accountKey)
    if (!mine) return null
    const listing = await readDoc('listings', mine.listingId)
    if (!listing) return null
    const property = await readDoc('properties', listing.propertyId)
    const specs = property && typeof property.specs === 'object' && property.specs ? property.specs as Record<string, unknown> : {}
    const loc = property && typeof property.location === 'object' && property.location ? property.location as Record<string, unknown> : {}
    const type = (typeof listing.propertyType === 'string' ? listing.propertyType : property?.propertyType) as PropertyType | undefined
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
    const rooms = num(specs.bedroomCount)
    const area = num(specs.totalAreaInSquareMeters)
    const facts = [
      type && TYPE_WORD[type] ? TYPE_WORD[type] : null,
      typeof loc.distrito === 'string' && loc.distrito ? loc.distrito : null,
      rooms ? `${rooms}\u00a0hab.` : null,
      area ? `${area.toLocaleString('en-US')}\u00a0m²` : null,
    ].filter(Boolean).join(' · ')
    const price = listing.price && typeof listing.price === 'object' ? listing.price as Record<string, unknown> : null
    const amount = num(price?.amount)
    const currency = price?.currency === 'USD' ? 'US$' : price?.currency === 'PEN' ? 'S/.' : null
    const media = listing.media && typeof listing.media === 'object' ? listing.media as Record<string, unknown> : {}
    const keys = Array.isArray(media.photoKeys) ? media.photoKeys : []
    const status = { status: listing.status as never, availability: listing.availability as never }
    let line: string | null
    if (company) {
      const uid = typeof listing.representationUid === 'string' ? listing.representationUid : null
      const profile = uid ? await readDoc('asesorProfiles', uid) : null
      const name = profile && typeof profile.name === 'string' ? profile.name.replace(/\s+/g, ' ').trim().slice(0, 60) : ''
      line = name ? `La atiende ${name}` : null
    } else {
      const since = sinceLine(mine.publishedAt)
      line = since ? `Tu publicación · ${since}` : 'Tu publicación'
    }
    return {
      listingId: mine.listingId,
      photoKey: safeImageKey(keys[0]),
      price: amount && currency ? `${currency} ${amount.toLocaleString('en-US')}${listing.operationType === 'alquiler' ? ' al mes' : ''}` : null,
      facts,
      status: { word: listingStatusWord(status, type), tone: listingStatusTone(status) },
      line,
      open: listing.status === 'active',
    }
  })()
  return within(read, READ_TIMEOUT_MS, null)
}

const hashed = new WeakMap<File, Promise<string>>()

/** One BlurHash per photo, in her order (at most 20); '' for a photo that cannot be read. */
export async function draftPhotoHashes(files: File[], hash: (f: File) => Promise<string> = generateBlurHash): Promise<string[]> {
  return Promise.all(files.slice(0, MAX_HASHES).map((f) => {
    let p = hashed.get(f)
    if (!p) {
      p = hash(f).catch(() => '')
      hashed.set(f, p)
    }
    return p
  }))
}

// Loaded once, lazily: the wizard pulls no Firestore code in until a house is read.
let firestore: Promise<[typeof import('firebase/firestore'), typeof import('@/lib/firebase')]> | null = null

async function readDoc(col: string, id: unknown): Promise<Record<string, unknown> | null> {
  if (typeof id !== 'string' || !DOC_ID.test(id)) return null
  try {
    firestore ??= Promise.all([import('firebase/firestore'), import('@/lib/firebase')]).catch((err) => {
      firestore = null
      throw err
    })
    const [{ doc, getDoc }, { db }] = await firestore
    const snap = await getDoc(doc(db, col, id))
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * What D4 shows of a house, from its public documents (`houses/{id}` behind
 * the `sharedHousesRead` rules flag, and public listings and properties).
 * Null when the house cannot be read.
 */
export async function readHouseView(houseId: string, deal: Deal): Promise<HouseView | null> {
  const read = (async () => {
    const house = await readDoc('houses', houseId)
    if (!house) return null
    const offers = house.offers && typeof house.offers === 'object' ? Object.keys(house.offers as object) : []
    const ids = offers.slice(0, 10)
    const leadId = typeof house.leadListingId === 'string' ? house.leadListingId : null
    const listings = await Promise.all(ids.map((id) => readDoc('listings', id)))
    const offerListings: Record<string, unknown> = {}
    ids.forEach((id, i) => { if (listings[i]) offerListings[id] = listings[i] })
    const lead = leadId ? (offerListings[leadId] as Record<string, unknown> | undefined) ?? await readDoc('listings', leadId) : null
    const leadProperty = lead ? await readDoc('properties', lead.propertyId) : null
    return houseViewFrom({ house, lead, leadProperty, offerListings, deal })
  })()
  return within(read, READ_TIMEOUT_MS, null)
}
