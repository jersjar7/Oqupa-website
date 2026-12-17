// DISC-25 — the reads behind the public inmobiliaria page, the asesor profile
// and Modo vitrina. Each is a plain Firestore read under the rules (flags
// inmobiliariasRead / asesorProfilesRead): a closed, review or unknown page
// reads as missing. No account is needed and nothing here writes, except a
// «Reportar esta página», which adds one write-only document to `reports`.
import { addDoc, collection, doc, getDoc, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { listingFromDoc, propertyFromDoc } from '@/services/firestoreService'
import type { ListingWithProperty } from '@/types/explore'
import type { Property } from '@/types/property'
import {
  isInmId, isListingId, isPageSlug, parseCompany, parseFeed, parseProfile, parseSlug,
  type AsesorProfile, type CompanyFeed, type PublicCompany, type SlugRecord,
} from '../lib/publicPages'

export const PAGE_REPORT_REASONS = [
  'Información falsa',
  'Se hace pasar por otra empresa o persona',
  'Contenido inapropiado',
  'Spam o publicidad',
  'Otro',
] as const
export type PageReportReason = (typeof PAGE_REPORT_REASONS)[number]

/** A read the rules refused is the same as a page that does not exist. */
async function readOrNull<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (err) {
    const code = (err as { code?: string } | null)?.code
    if (code === 'permission-denied' || code === 'not-found') return null
    throw err
  }
}

async function withProperties(listings: ReturnType<typeof listingFromDoc>[]): Promise<ListingWithProperty[]> {
  const propertyIds = [...new Set(listings.map((l) => l.propertyId).filter(isListingId))]
  const snaps = await Promise.all(propertyIds.map((id) => readOrNull(() => getDoc(doc(db, 'properties', id)))))
  const props = new Map<string, Property>()
  for (const s of snaps) if (s?.exists()) props.set(s.id, propertyFromDoc(s.id, s.data() as Record<string, unknown>))
  return listings.filter((l) => props.has(l.propertyId)).map((listing) => ({ listing, property: props.get(listing.propertyId)! }))
}

export const publicPagesService = {
  async resolveSlug(slug: string): Promise<SlugRecord | null> {
    if (!isPageSlug(slug)) return null
    const snap = await readOrNull(() => getDoc(doc(db, 'slugs', slug)))
    return snap?.exists() ? parseSlug(snap.data()) : null
  },

  async getCompany(inmId: string): Promise<PublicCompany | null> {
    if (!isInmId(inmId)) return null
    const snap = await readOrNull(() => getDoc(doc(db, 'inmobiliarias', inmId)))
    return snap?.exists() ? parseCompany(inmId, snap.data()) : null
  },

  async getFeed(inmId: string): Promise<CompanyFeed | null> {
    if (!isInmId(inmId)) return null
    const snap = await readOrNull(() => getDoc(doc(db, 'inmobiliariaFeeds', inmId)))
    return snap?.exists() ? parseFeed(snap.data()) : null
  },

  /**
   * The page's listings, in the feed's order (newest first). Only those the
   * feed names AND that are this inmobiliaria's and active right now.
   */
  async getCompanyListings(inmId: string, listingIds: readonly string[]): Promise<ListingWithProperty[]> {
    if (!isInmId(inmId) || listingIds.length === 0) return []
    const snap = await getDocs(query(
      collection(db, 'listings'),
      where('inmId', '==', inmId),
      where('status', '==', 'active'),
      limit(500),
    ))
    const byId = new Map(snap.docs.map((d) => [d.id, listingFromDoc(d.id, d.data() as Record<string, unknown>)]))
    const ordered = listingIds.map((id) => byId.get(id)).filter((l): l is NonNullable<typeof l> => !!l && l.inmId === inmId && l.status === 'active')
    return withProperties(ordered)
  },

  async getProfile(uid: string): Promise<AsesorProfile | null> {
    if (!isListingId(uid)) return null
    const snap = await readOrNull(() => getDoc(doc(db, 'asesorProfiles', uid)))
    return snap?.exists() ? parseProfile(uid, snap.data()) : null
  },

  async getProfiles(uids: readonly string[]): Promise<Map<string, AsesorProfile | null>> {
    const unique = [...new Set(uids.filter(isListingId))].slice(0, 40)
    const found = await Promise.all(unique.map(async (u) => [u, await publicPagesService.getProfile(u).catch(() => null)] as const))
    return new Map(found)
  },

  /** An asesor's listings by id, active ones only (a hidden one reads as refused). */
  async getListingsByIds(ids: readonly string[], max = 60): Promise<ListingWithProperty[]> {
    const wanted = [...new Set(ids.filter(isListingId))].slice(0, max)
    const snaps = await Promise.all(wanted.map((id) => readOrNull(() => getDoc(doc(db, 'listings', id))).catch(() => null)))
    const listings = snaps
      .filter((s): s is NonNullable<typeof s> => !!s?.exists())
      .map((s) => listingFromDoc(s.id, s.data() as Record<string, unknown>))
      .filter((l) => l.status === 'active')
    return withProperties(listings)
  },

  /**
   * PRO-11 (w-agent-own) — the asesor's own rating count as last published on
   * a Monday (RATE-01: `asesorRatingPublished/{uid}`, readable only by him,
   * behind `ratingsRead`). 0 when nothing was published yet; null when it
   * cannot be read (switched off, not his, offline) — then nothing is shown.
   */
  async getMyRatingCount(uid: string): Promise<number | null> {
    if (!isListingId(uid)) return null
    try {
      const snap = await getDoc(doc(db, 'asesorRatingPublished', uid))
      if (!snap.exists()) return 0
      const n = (snap.data() as { count?: unknown } | undefined)?.count
      return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : 0
    } catch {
      return null
    }
  },

  /** «Reportar esta página»: write-only, like «Reportar anuncio» (rules: reports, page shape). */
  async reportPage(input: { pageKind: 'inmobiliaria' | 'asesor'; pageId: string; reason: PageReportReason }): Promise<void> {
    await addDoc(collection(db, 'reports'), {
      pageKind: input.pageKind,
      pageId: input.pageId,
      reporterId: auth.currentUser?.uid ?? null,
      reason: input.reason,
      createdAt: serverTimestamp(),
    })
  },
}
