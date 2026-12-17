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
import { houseViewFrom, parseMatches, type HouseMatch, type HouseView, type SharedHouseChoice } from './houseMatch'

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

/**
 * ES LA MISMA (house.join) or ES OTRA CASA (house.notSame) for the listing
 * just published. A lost answer is sent once more with the same key (the
 * gateway answers a replay with the first answer); a refusal is final.
 * True when the server applied it.
 */
export async function sendHouseChoice({ accountKey, listingId, choice, send = call }: {
  accountKey: string
  listingId: string
  choice: SharedHouseChoice
  send?: Send
}): Promise<boolean> {
  const envelope = {
    command: choice.choice === 'join' ? 'house.join' : 'house.notSame',
    accountKey,
    target: { kind: 'listing', id: listingId },
    args: { houseId: choice.houseId },
    idempotencyKey: newIdempotencyKey(),
  }
  const once = async (): Promise<'applied' | 'refused' | 'lost'> => {
    const out = await within(
      send(envelope).then((r) => (r.ok ? 'applied' as const : r.thrown ? 'lost' as const : 'refused' as const)),
      CHOICE_TIMEOUT_MS,
      'lost' as const,
    )
    return out
  }
  let result = await once()
  if (result === 'lost') result = await once()
  if (result !== 'applied') console.warn('PUB-21: the shared-house choice was not applied for listing', listingId, result)
  return result === 'applied'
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
