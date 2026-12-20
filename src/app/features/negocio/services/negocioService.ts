// NEG-20 — what the business Resumen and Propiedades read and change. The
// server decides everything; these only carry its answers to the screens.
//
//   listing.list           (ACC-06) the inmobiliaria's listings: ids, status,
//                          whether the caller is in charge.
//   representation.assign  (LST-01) «Asignar asesor»: one listing to one
//                          seated member; her WhatsApp gets its buyers.
//   listings/{id}, properties/{id}
//                          what a row shows (the rules let an active member
//                          read the company's listings in any status, behind
//                          `companyListingsRead`).
//   ownerListingAnalytics/{id}
//                          a listing's numbers — the admins and the member
//                          in charge (`companyListingsRead`).
//   teamAnalytics/{inmId}  the whole inmobiliaria (AN-02) — the admins, while
//                          the plan is on (`teamNumbersRead`).
//   teamMemberAnalytics/{inmId}_{uid}
//                          one asesor's own row (NEG-24) — that asesor and
//                          the admins, behind the same flag.
import { call, newIdempotencyKey, type Refusal, type Result } from '@/app/features/inmobiliaria/services/membershipService'
import { isRowStatus, listingPeriod30, teamNumbersFrom, type PeriodCounts, type RowStatus, type TeamNumbers } from '../lib/negocioNumbers'
import { memberAnalyticsFrom, sumSources, teamAnalyticsFrom, type MemberAnalytics, type TeamAnalytics } from '../lib/teamAnalytics'
import type { PeriodKey, Sources } from '@/app/features/analytics/types'
import { listingRecordFrom, type ListingRecord } from '../lib/groupNumbers'

export { newIdempotencyKey }
export type { Refusal }

export const LOAD_FAILED = 'No pudimos cargar tus propiedades. Vuelve a intentarlo.'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const ID = /^[A-Za-z0-9_-]{1,128}$/

export interface ListedListing {
  id: string
  status: RowStatus
  aTuCargo: boolean
}

/** Propiedades (ACC-06's listing.list), in the inmobiliaria's account; only statuses the numbers count. */
export async function listCompanyListings(inmId: string): Promise<Result<{ listings: ListedListing[]; truncated: boolean; defaultAttendeeName?: string }>> {
  const out = await call({
    command: 'listing.list',
    accountKey: `inm_${inmId}`,
    target: { kind: 'account', id: 'mine' },
    args: {},
    idempotencyKey: newIdempotencyKey(),
  })
  if (!out.ok) return out
  const rows = Array.isArray(out.data.listings) ? (out.data.listings as Record<string, unknown>[]) : []
  const listings: ListedListing[] = []
  for (const r of rows) {
    const id = text(r.id)
    if (!ID.test(id) || !isRowStatus(r.status)) continue
    listings.push({ id, status: r.status, aTuCargo: r.aTuCargo === true })
  }
  // FIX-Q-w-team: who attends by default — named to the member who has a house in charge (she reads no team).
  const named = text(out.data.defaultAttendeeName).trim()
  return { ok: true, listings, truncated: out.data.truncated === true, ...(named && named.length <= 120 ? { defaultAttendeeName: named } : {}) }
}

/** «Devolver»: the member in charge gives one house back to the inmobiliaria (representation.handBack). The same key on a retry. */
export async function handBackListing(inmId: string, listingId: string, idempotencyKey: string): Promise<Result<object>> {
  const out = await call({
    command: 'representation.handBack',
    accountKey: `inm_${inmId}`,
    target: { kind: 'listing', id: listingId },
    args: {},
    idempotencyKey,
  })
  return out.ok ? { ok: true } : out
}

/** «Asignar asesor» on one listing. The same key on a retry: a lost answer is never a second change. */
export async function assignAsesor(inmId: string, listingId: string, asesorUid: string, idempotencyKey: string): Promise<Result<object>> {
  const out = await call({
    command: 'representation.assign',
    accountKey: `inm_${inmId}`,
    target: { kind: 'listing', id: listingId },
    args: { asesorUid },
    idempotencyKey,
  })
  return out.ok ? { ok: true } : out
}

export interface RowFacts {
  id: string
  status: RowStatus
  /** The member in charge now; null = «Sin asesor». */
  asesorUid: string | null
  price: { amount: number; currency: string } | null
  operationType: string | null
  propertyType: string | null
  rentalDurationType: string | null
  district: string | null
  urbanizacion: string | null
  photoKey: string | null
  boosted: boolean
  /** LST-05: the listing's version (what «Pausar» says it saw) and its group. */
  version?: number | null
  groupId?: string | null
}

function photoOf(...media: unknown[]): string | null {
  for (const m of media) {
    const keys = (m as { photoKeys?: unknown } | null)?.photoKeys
    if (Array.isArray(keys) && typeof keys[0] === 'string' && keys[0]) return keys[0]
  }
  for (const m of media) {
    const urls = (m as { propertyPhotoUrls?: unknown } | null)?.propertyPhotoUrls
    if (Array.isArray(urls) && typeof urls[0] === 'string' && urls[0]) return urls[0]
  }
  return null
}

export function rowFactsFrom(id: string, status: RowStatus, listing: Record<string, unknown> | null, property: Record<string, unknown> | null): RowFacts {
  const l = listing ?? {}
  const p = property ?? {}
  const rep = (l.representation ?? null) as Record<string, unknown> | null
  const price = (l.price ?? null) as Record<string, unknown> | null
  const loc = (p.location ?? {}) as Record<string, unknown>
  const amount = typeof price?.amount === 'number' && price.amount > 0 ? price.amount : null
  return {
    id,
    status,
    asesorUid: rep && typeof rep.uid === 'string' && rep.uid ? rep.uid : null,
    price: amount !== null ? { amount, currency: text(price?.currency) } : null,
    operationType: text(l.operationType) || text(p.operationType) || null,
    propertyType: text(p.propertyType) || null,
    rentalDurationType: text(p.rentalDurationType) || null,
    district: text(loc.distrito).trim() || null,
    urbanizacion: text(loc.urbanizacion).trim() || null,
    photoKey: photoOf(l.media, p.media),
    boosted: l.isBoosted === true,
    version: typeof l.version === 'number' && Number.isInteger(l.version) && l.version >= 0 ? l.version : 0,
    groupId: typeof l.groupId === 'string' && ID.test(l.groupId) ? l.groupId : null,
  }
}

export interface Row extends RowFacts {
  aTuCargo: boolean
  /** The listing's 30 days; null = no record yet (published today) or not readable. */
  numbers: PeriodCounts | null
}

async function readDoc(path: string, id: string, deniedIsNone = true): Promise<Record<string, unknown> | null> {
  const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
  try {
    const snap = await getDoc(doc(db, path, id))
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null
  } catch (err) {
    // A record the rules do not open to this person (an asesor's listing in
    // someone else's charge) is no record for her.
    if (deniedIsNone && (err as { code?: unknown } | null)?.code === 'permission-denied') return null
    throw err
  }
}

/** Each listing with what its row shows, and its 30 days when `withNumbers`. Throws when a read fails. */
export async function loadRows(listed: ListedListing[], withNumbers: boolean): Promise<Row[]> {
  return Promise.all(listed.map(async (it) => {
    const [listing, numbers] = await Promise.all([
      readDoc('listings', it.id),
      withNumbers ? readDoc('ownerListingAnalytics', it.id).then(listingPeriod30) : Promise.resolve(null),
    ])
    const propertyId = text(listing?.propertyId)
    const property = ID.test(propertyId) ? await readDoc('properties', propertyId) : null
    return { ...rowFactsFrom(it.id, it.status, listing, property), aTuCargo: it.aTuCargo, numbers }
  }))
}

/**
 * The inmobiliaria's team numbers. 'none': not built yet (the plan just
 * started, or the nightly has not run since); 'error': not readable.
 */
export async function readTeamNumbers(inmId: string): Promise<TeamNumbers | 'none' | 'error'> {
  try {
    // Refused (the plan paused, the flag off) is not «not built yet».
    const raw = await readDoc('teamAnalytics', inmId, false)
    if (!raw) return 'none'
    return teamNumbersFrom(inmId, raw) ?? 'error'
  } catch {
    return 'error'
  }
}

// ── NEG-24: Analítica for an inmobiliaria ───────────────────────────────────

/**
 * The whole team page (admins). 'none': not built yet; 'error': not readable
 * (refused — the plan paused, the flag off — is never «not built yet»).
 */
export async function readTeamAnalytics(inmId: string): Promise<TeamAnalytics | 'none' | 'error'> {
  try {
    const raw = await readDoc('teamAnalytics', inmId, false)
    if (!raw) return 'none'
    return teamAnalyticsFrom(inmId, raw) ?? 'error'
  } catch {
    return 'error'
  }
}

/** One asesor's own row (teamMemberAnalytics/{inmId}_{uid}). */
export async function readMyTeamRow(inmId: string, uid: string): Promise<MemberAnalytics | 'none' | 'error'> {
  if (!ID.test(inmId) || !ID.test(uid)) return 'error'
  try {
    const raw = await readDoc('teamMemberAnalytics', `${inmId}_${uid}`, false)
    if (!raw) return 'none'
    return memberAnalyticsFrom(raw) ?? 'error'
  } catch {
    return 'error'
  }
}

/**
 * «Cómo llegaron» of the whole inmobiliaria for one period: each listing's
 * recorded arrivals (its ownerListingAnalytics record, read by the admins),
 * added up. A record that cannot be read leaves its opens as «Sin dato».
 */
export async function readTeamSources(inmId: string, period: PeriodKey): Promise<Sources | 'error'> {
  const out = await listCompanyListings(inmId)
  if (!out.ok) return 'error'
  try {
    const records = await Promise.all(out.listings.map((l) => readDoc('ownerListingAnalytics', l.id)))
    return sumSources(records.map((r) => {
      const p = ((r?.periods ?? {}) as Record<string, unknown>)[period] as { sources?: Sources } | undefined
      return p?.sources ?? null
    }))
  } catch {
    return 'error'
  }
}

/** A member's own page (ADR-058) still holds personal listings — Analítica then links to it. */
export async function hasPersonalPage(uid: string): Promise<boolean> {
  if (!ID.test(uid)) return false
  try {
    const raw = await readDoc('ownerAnalytics', uid)
    return Array.isArray(raw?.listings) && raw.listings.length > 0
  } catch {
    return false
  }
}

// ── NEG-37: a group's numbers ───────────────────────────────────────────────

/**
 * Each listing's whole record (ownerListingAnalytics — the admins read every
 * one, behind `companyListingsRead`): its daily opens and its three periods.
 * A listing with no record yet is null. A refused read (the plan lapsed, the
 * rules) throws like any failed read — never «numbers tomorrow».
 */
export async function readListingRecords(ids: string[]): Promise<Map<string, ListingRecord | null>> {
  const out = await Promise.all(ids.map(async (id) => [id, listingRecordFrom(id, await readDoc('ownerListingAnalytics', id, false))] as const))
  return new Map(out)
}
