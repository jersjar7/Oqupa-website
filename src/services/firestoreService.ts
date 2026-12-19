import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  updateDoc,
  deleteDoc,
  setDoc,
  serverTimestamp,
  writeBatch,
  runTransaction,
  Timestamp,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '@/lib/firebase'
import { getOrCreateClientId } from '@/lib/clientId'
import type { SearchFilters } from '@/hooks/useMapSearchReport'
import { callableErrorMessage } from '@/lib/friendlyErrors'
import { AnalyticsLogger, type ClaimAttemptResult } from '@/lib/analytics'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import type { ContactTimeSlot, SupportedCountryCode, OperationType } from '@/types/enums'
import type { ListingWithProperty, ExploreListingsPage } from '@/types/explore'
import type { RealtorApplication } from '@/types/realtorApplication'
import type { RealtorClaim } from '@/types/realtorClaim'

// Maps a claimOpportunity Cloud Function error to a user-facing Spanish message.
// The CF sends Spanish messages via HttpsError for its business refusals, so
// those are shown; a dropped connection or timeout (the SDK's own English
// "internal" / "deadline-exceeded") says so instead (audit 2026-11-02).
function mapClaimError(err: unknown): string {
  return callableErrorMessage(err, { fallback: 'No se pudo reclamar la oportunidad. Intenta de nuevo.' })
}

// Rejection reasons claimOpportunity sends as HttpsError details: { reason }.
const CLAIM_REJECTION_REASONS: readonly ClaimAttemptResult[] = [
  'limit_reached',
  'full',
  'duplicate',
  'error',
]

// Reads the claim_attempted result off a claimOpportunity error. Only a
// Functions error carries a server reason; anything else, or a reason we do
// not know, is 'error'.
function claimResultFromError(err: unknown): ClaimAttemptResult {
  const e = err as { code?: unknown; details?: { reason?: unknown } }
  const isFunctionsError =
    typeof e?.code === 'string' && e.code.startsWith('functions/')
  if (!isFunctionsError) return 'error'
  const reason = e.details?.reason
  return CLAIM_REJECTION_REASONS.find((r) => r === reason) ?? 'error'
}

// Analytics only observes: a failure here must never change the claim outcome.
function logClaimAttempt(listingId: string, result: ClaimAttemptResult) {
  try {
    AnalyticsLogger.claimAttempted(listingId, result)
  } catch {
    // ignore
  }
}

// Strip undefined values recursively (Firestore rejects undefined)
// Omits undefined keys entirely to avoid writing null for fields that don't exist
function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) {
      // Skip undefined keys entirely instead of converting to null
      continue
    } else if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !(value instanceof Date) &&
      !('toDate' in value) // Firestore Timestamp
    ) {
      result[key] = stripUndefined(value as Record<string, unknown>)
    } else {
      result[key] = value
    }
  }
  return result
}

// Timestamp converter
/** `representation.uid` as stored: a uid, null ("sin asesor"), or undefined when absent. */
function representationUidOf(rep: unknown): string | null | undefined {
  if (!rep || typeof rep !== 'object' || !('uid' in rep)) return undefined
  const uid = (rep as { uid?: unknown }).uid
  return typeof uid === 'string' && uid ? uid : null
}

/** DISC-23: the Soy asesor answers on an application, when it has them. */
function soyAsesorFieldsOf(data: Record<string, unknown>): Pick<RealtorApplication, 'experienceRange' | 'mvcsNumber' | 'worksWith' | 'inmRuc'> {
  const out: Pick<RealtorApplication, 'experienceRange' | 'mvcsNumber' | 'worksWith' | 'inmRuc'> = {}
  const range = data['experienceRange']
  if (range === 'lt1' || range === '1to5' || range === 'gt5') out.experienceRange = range
  if (typeof data['mvcsNumber'] === 'string') out.mvcsNumber = data['mvcsNumber']
  const ww = data['worksWith']
  if (ww === 'independent' || ww === 'inmobiliaria') out.worksWith = ww
  if (typeof data['inmRuc'] === 'string') out.inmRuc = data['inmRuc']
  return out
}

function toDate(value: unknown): Date {
  if (!value) {
    console.warn('[firestoreService] Missing timestamp field, defaulting to epoch')
    return new Date(0)
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as Timestamp).toDate()
  }
  if (typeof value === 'string') return new Date(value)
  console.warn('[firestoreService] Unexpected timestamp format:', value)
  return new Date(0)
}

/** RE-01: a takedown by the Oqupa team, read only; undefined when the listing is not held. */
function moderationHoldOf(v: unknown): Listing['moderationHold'] {
  if (!v || typeof v !== 'object') return undefined
  const h = v as Record<string, unknown>
  if (!Array.isArray(h['caseIds']) || h['caseIds'].length === 0) return undefined
  return { reason: typeof h['reason'] === 'string' && h['reason'] ? h['reason'] : null }
}

export function listingFromDoc(id: string, data: Record<string, unknown>): Listing {
  const priceData = data['price'] as Record<string, unknown> | undefined
  const contactData = data['contactInfo'] as Record<string, unknown> | undefined
  const mediaData = data['media'] as Record<string, unknown> | undefined

  return {
    id,
    role: (data['role'] as Listing['role']) ?? 'owner',
    ownerId: data['ownerId'] as string,
    propertyId: data['propertyId'] as string,
    description: (data['description'] as string) ?? '',
    operationType: (data['operationType'] as Listing['operationType']) ?? 'venta',
    price: {
      amount: (priceData?.['amount'] as number) ?? 0,
      currency: ((priceData?.['currency'] as string) ?? 'PEN') as Listing['price']['currency'],
    },
    contactInfo: contactData
      ? {
          whatsappPhoneNumber: contactData['whatsappPhoneNumber'] as string,
          countryCode: (contactData['countryCode'] as SupportedCountryCode) ?? 'peru',
          preferredContactTimeSlot:
            (contactData['preferredContactTimeSlot'] as ContactTimeSlot) ?? 'anytime',
          additionalContactNotes: contactData['additionalContactNotes'] as string | undefined,
        }
      : undefined,
    status: (data['status'] as Listing['status']) ?? 'draft',
    viewCount: (data['viewCount'] as number) ?? 0,
    contactClickCount: (data['contactClickCount'] as number) ?? 0,
    createdAt: toDate(data['createdAt']),
    publishedAt: data['publishedAt'] ? toDate(data['publishedAt']) : undefined,
    expiresAt: data['expiresAt'] ? toDate(data['expiresAt']) : undefined,
    updatedAt: toDate(data['updatedAt']),
    media: {
      propertyPhotoUrls: (mediaData?.['propertyPhotoUrls'] as string[]) ?? [],
      photoKeys: (mediaData?.['photoKeys'] as string[]) ?? undefined,
      thumbnailPhotoUrls: (mediaData?.['thumbnailPhotoUrls'] as string[]) ?? undefined,
      photoBlurHashes: (mediaData?.['photoBlurHashes'] as string[]) ?? undefined,
      primaryPhotoMicroThumb: (mediaData?.['primaryPhotoMicroThumb'] as string) ?? undefined,
    },
    wantsRealtorHelp: (data['wantsRealtorHelp'] as boolean) ?? false,
    maxRealtors: (data['maxRealtors'] as number) ?? 3,
    currentClaimsCount: (data['currentClaimsCount'] as number) ?? 0,
    assignedRealtorId: data['assignedRealtorId'] as string | undefined,
    assignedRealtorPhoneNumber: data['assignedRealtorPhoneNumber'] as string | undefined,
    ownerDisplayName: data['ownerDisplayName'] as string | undefined,
    ownerPhotoKey: data['ownerPhotoKey'] as string | undefined,
    ownerIsVerified: data['ownerIsVerified'] as boolean | undefined,
    ownerMemberSinceYear: data['ownerMemberSinceYear'] as number | undefined,
    assignmentStatus: data['assignmentStatus'] as Listing['assignmentStatus'],
    declinedRealtorIds: data['declinedRealtorIds'] as string[] | undefined,
    inmId: typeof data['inmId'] === 'string' && data['inmId'] ? (data['inmId'] as string) : undefined,
    representationUid: representationUidOf(data['representation']),
    // Boost fields
    isBoosted: (data['isBoosted'] as boolean) ?? false,
    boostedUntil: data['boostedUntil'] ? toDate(data['boostedUntil']) : undefined,
    boostTier: data['boostTier'] as Listing['boostTier'],
    boostScore: (data['boostScore'] as number) ?? 1,
    // Location privacy fields
    showExactLocation: (data['showExactLocation'] as boolean) ?? true,
    displayLatitude: data['displayLatitude'] as number | undefined,
    displayLongitude: data['displayLongitude'] as number | undefined,
    version: Number.isInteger(data['version']) ? (data['version'] as number) : undefined,
    contactNotes: typeof data['contactNotes'] === 'string' ? data['contactNotes'] : undefined,
    availability: data['availability'] === 'reserved' ? 'reserved' : undefined,
    reservedAt: data['reservedAt'] ? toDate(data['reservedAt']) : undefined,
    reservedConfirmedAt: data['reservedConfirmedAt'] ? toDate(data['reservedConfirmedAt']) : undefined,
    availabilityConfirmedAt: data['availabilityConfirmedAt'] ? toDate(data['availabilityConfirmedAt']) : undefined,
    asesorMvcs: typeof data['asesorMvcs'] === 'string' ? data['asesorMvcs'] : undefined,
    moderationHold: moderationHoldOf(data['moderationHold']),
    houseId: typeof data['houseId'] === 'string' && data['houseId'] ? data['houseId'] : undefined,
    onSharedPin: data['onSharedPin'] === false ? false : undefined,
  }
}

export function propertyFromDoc(id: string, data: Record<string, unknown>): Property {
  const specsData = data['specs'] as Record<string, unknown> | undefined
  const locationData = data['location'] as Record<string, unknown> | undefined
  const mediaData = data['media'] as Record<string, unknown> | undefined
  const priceData = data['currentPrice'] as Record<string, unknown> | undefined

  const rentalDurationType = data['rentalDurationType'] as string | undefined
  return {
    id,
    listedByUserId: data['listedByUserId'] as string,
    propertyType: (data['propertyType'] as Property['propertyType']) ?? 'casa',
    operationType: (data['operationType'] as Property['operationType']) ?? 'venta',
    ...(rentalDurationType ? { rentalDurationType: rentalDurationType as Property['rentalDurationType'] } : {}),
    specs: {
      totalAreaInSquareMeters: (specsData?.['totalAreaInSquareMeters'] as number) ?? 0,
      bedroomCount: specsData?.['bedroomCount'] as number | undefined,
      bathroomCount: specsData?.['bathroomCount'] as number | undefined,
      availableParkingSpaces: (specsData?.['availableParkingSpaces'] as number) ?? 0,
      propertyAmenities: (specsData?.['propertyAmenities'] as string[]) ?? [],
      hasPrivateBathroom: specsData?.['hasPrivateBathroom'] as boolean | undefined,
    },
    location: {
      latitude: (locationData?.['latitude'] as number) ?? 0,
      longitude: (locationData?.['longitude'] as number) ?? 0,
      calle: (locationData?.['calle'] as string) ?? '',
      urbanizacion: (locationData?.['urbanizacion'] as string) ?? '',
      distrito: (locationData?.['distrito'] as string) ?? '',
      provincia: (locationData?.['provincia'] as string) ?? '',
      departamento: (locationData?.['departamento'] as string) ?? '',
      countryIsoCode: (locationData?.['countryIsoCode'] as string) ?? 'PE',
    },
    currentPrice: {
      amount: (priceData?.['amount'] as number) ?? 0,
      currency: ((priceData?.['currency'] as string) ?? 'PEN') as Property['currentPrice']['currency'],
    },
    normalizedAddress: (data['normalizedAddress'] as string) ?? '',
    media: {
      propertyPhotoUrls: (mediaData?.['propertyPhotoUrls'] as string[]) ?? [],
      photoKeys: (mediaData?.['photoKeys'] as string[]) ?? undefined,
      thumbnailPhotoUrls: (mediaData?.['thumbnailPhotoUrls'] as string[]) ?? undefined,
      photoBlurHashes: (mediaData?.['photoBlurHashes'] as string[]) ?? undefined,
      primaryPhotoMicroThumb: (mediaData?.['primaryPhotoMicroThumb'] as string) ?? undefined,
    },
    updatedAt: toDate(data['updatedAt']),
    isAvailable: (data['isAvailable'] as boolean) ?? true,
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// On-duty developer for the current day, Lima time. Mirrors the team duty
// rotation; MUST stay in sync with the CF copy in
// oqupa/functions/index.js (bugReportDutyName).
function bugReportDutyName(): string {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    weekday: 'long',
  }).format(new Date())
  const duty: Record<string, string> = {
    Monday: 'Kenny',
    Tuesday: 'Sarah',
    Wednesday: 'Kenny',
    Thursday: 'Samuel',
    Friday: 'Jerson',
    Saturday: 'Sarah',
    Sunday: 'Jerson',
  }
  // duty covers all 7 weekdays; || 'Jerson' is a dead-code safety guard
  /* v8 ignore start */
  return duty[weekday] || 'Jerson'
  /* v8 ignore stop */
}

export const firestoreService = {
  /**
   * The TRUE location of a listing that hides its exact position.
   *
   * For a masked listing the public property document carries only the blurred
   * point and no street (ADR-015 Phase 2), so the edit form must not pre-fill
   * from it — the owner would be shown a pin 100-350m from their own house.
   *
   * Readable only by the person who listed the property. Returns null for
   * anyone else, and for listings that were never masked, so callers can simply
   * fall back to the public values.
   */
  async getPrivatePropertyLocation(propertyId: string): Promise<{
    latitude: number
    longitude: number
    calle: string
  } | null> {
    try {
      const snap = await getDoc(doc(db, 'properties', propertyId, 'private', 'location'))
      if (!snap.exists()) return null
      const d = snap.data()
      if (typeof d['latitude'] !== 'number' || typeof d['longitude'] !== 'number') return null
      return {
        latitude: d['latitude'] as number,
        longitude: d['longitude'] as number,
        calle: (d['calle'] as string) ?? '',
      }
    } catch {
      // Denied means "not the owner" — a normal outcome, not an error worth
      // surfacing. The caller falls back to the public location.
      return null
    }
  },

  // Direct mail-collection write. Degraded fallback for when reCAPTCHA is
  // unavailable; the primary path is the submitBugReportWithCaptcha CF.
  async submitBugReport(report: {
    contact: string
    description: string
    technical: string
    pageUrl: string
    userAgent: string
  }) {
    const mailRef = collection(db, 'mail')
    return addDoc(mailRef, {
      to: 'admin@oqupa.com',
      message: {
        subject: `[Bug web] Para ${bugReportDutyName()}`,
        html: `
          <h2>Reporte de error en la web</h2>
          <table style="border-collapse:collapse;font-family:sans-serif;">
            <tr><td style="padding:8px;font-weight:bold;vertical-align:top;">Contacto:</td><td style="padding:8px;">${escapeHtml(report.contact)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;vertical-align:top;">Descripción:</td><td style="padding:8px;white-space:pre-wrap;">${escapeHtml(report.description)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;vertical-align:top;">Página:</td><td style="padding:8px;">${escapeHtml(report.pageUrl)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;vertical-align:top;">Navegador:</td><td style="padding:8px;">${escapeHtml(report.userAgent)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;vertical-align:top;">Detalles técnicos:</td><td style="padding:8px;"><pre style="white-space:pre-wrap;font-size:12px;background:#f5f5f5;padding:8px;border-radius:4px;">${escapeHtml(report.technical) || '—'}</pre></td></tr>
          </table>
        `,
      },
    })
  },

  async getActiveListingsWithProperties(): Promise<ListingWithProperty[]> {
    const q = query(
      collection(db, 'listings'),
      where('status', '==', 'active')
    )
    const snapshot = await getDocs(q)
    const listings = snapshot.docs.map((d) =>
      listingFromDoc(d.id, d.data() as Record<string, unknown>)
    )

    // Batch-fetch unique properties
    const propertyIds = [...new Set(listings.map((l) => l.propertyId))]
    const propertyDocs = await Promise.all(
      propertyIds.map((id) => getDoc(doc(db, 'properties', id)))
    )
    const propertyMap = new Map<string, Property>()
    for (const snap of propertyDocs) {
      if (snap.exists()) {
        propertyMap.set(
          snap.id,
          propertyFromDoc(snap.id, snap.data() as Record<string, unknown>)
        )
      }
    }

    return listings
      .filter((l) => propertyMap.has(l.propertyId))
      .map((listing) => {
        const property = propertyMap.get(listing.propertyId)!
        return { listing, property }
      })
  },

  async getActiveListingsWithPropertiesPaginated(
    pageSize: number = 30,
    cursor?: QueryDocumentSnapshot,
    operationType?: OperationType,
  ): Promise<ExploreListingsPage> {
    const constraints = [
      where('status', '==', 'active'),
      ...(operationType ? [where('operationType', '==', operationType)] : []),
      orderBy('boostScore', 'desc'),
      orderBy('publishedAt', 'desc'),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(pageSize),
    ]

    const q = query(collection(db, 'listings'), ...constraints)

    const snapshot = await getDocs(q)
    const listings = snapshot.docs.map((d) =>
      listingFromDoc(d.id, d.data() as Record<string, unknown>)
    )

    // Batch-fetch unique properties
    const propertyIds = [...new Set(listings.map((l) => l.propertyId))]
    const propertyDocs = await Promise.all(
      propertyIds.map((id) => getDoc(doc(db, 'properties', id)))
    )
    const propertyMap = new Map<string, Property>()
    for (const snap of propertyDocs) {
      if (snap.exists()) {
        propertyMap.set(
          snap.id,
          propertyFromDoc(snap.id, snap.data() as Record<string, unknown>)
        )
      }
    }

    const items = listings
      .filter((l) => propertyMap.has(l.propertyId))
      .map((listing) => {
        const property = propertyMap.get(listing.propertyId)!
        return { listing, property }
      })

    const lastDoc = snapshot.docs.length > 0
      ? snapshot.docs[snapshot.docs.length - 1]
      : undefined

    return {
      items,
      lastDoc,
      hasMore: snapshot.docs.length === pageSize,
    }
  },

  async getUserListingsWithProperties(
    userId: string
  ): Promise<ListingWithProperty[]> {
    const listings = await this.getUserListings(userId)

    const propertyIds = [...new Set(listings.map((l) => l.propertyId))]
    const propertyDocs = await Promise.all(
      propertyIds.map((id) => getDoc(doc(db, 'properties', id)))
    )
    const propertyMap = new Map<string, Property>()
    for (const snap of propertyDocs) {
      if (snap.exists()) {
        propertyMap.set(
          snap.id,
          propertyFromDoc(snap.id, snap.data() as Record<string, unknown>)
        )
      }
    }

    return listings
      .filter((l) => propertyMap.has(l.propertyId))
      .map((listing) => {
        const property = propertyMap.get(listing.propertyId)!
        return { listing, property }
      })
  },

  async getUserListings(userId: string): Promise<Listing[]> {
    const q = query(
      collection(db, 'listings'),
      where('ownerId', '==', userId)
    )
    const snapshot = await getDocs(q)
    return snapshot.docs.map((d) =>
      listingFromDoc(d.id, d.data() as Record<string, unknown>)
    )
  },

  async getAgentAssignedListingsWithProperties(agentId: string): Promise<{ listing: Listing; property: Property }[]> {
    const q = query(
      collection(db, 'listings'),
      where('assignedRealtorId', '==', agentId),
      orderBy('createdAt', 'desc')
    )
    const snapshot = await getDocs(q)
    const listings = snapshot.docs.map((d) =>
      listingFromDoc(d.id, d.data() as Record<string, unknown>)
    )

    if (listings.length === 0) return []

    const propertyIds = [...new Set(listings.map((l) => l.propertyId))]
    const propertyMap = new Map<string, Property>()
    const batchSize = 30
    for (let i = 0; i < propertyIds.length; i += batchSize) {
      const batch = propertyIds.slice(i, i + batchSize)
      const propQuery = query(
        collection(db, 'properties'),
        where('__name__', 'in', batch)
      )
      const propSnapshot = await getDocs(propQuery)
      propSnapshot.docs.forEach((d) => {
        propertyMap.set(d.id, propertyFromDoc(d.id, d.data() as Record<string, unknown>))
      })
    }

    return listings
      .filter((l) => propertyMap.has(l.propertyId))
      .map((listing) => ({
        listing,
        property: propertyMap.get(listing.propertyId)!,
      }))
  },

  async getListingById(listingId: string): Promise<Listing | null> {
    let snap
    try {
      snap = await getDoc(doc(db, 'listings', listingId))
    } catch (e) {
      // ADR-091: a listing the public pages do not show (deactivated,
      // deleted…) is refused to everyone but its owner and asesor. To this
      // visitor it is gone: "not found", never "check your connection".
      if ((e as { code?: string } | null)?.code === 'permission-denied') return null
      throw e
    }
    if (!snap.exists()) return null
    return listingFromDoc(snap.id, snap.data() as Record<string, unknown>)
  },

  async getPropertyById(propertyId: string): Promise<Property | null> {
    const snap = await getDoc(doc(db, 'properties', propertyId))
    if (!snap.exists()) return null
    return propertyFromDoc(snap.id, snap.data() as Record<string, unknown>)
  },

  async getListingWithProperty(
    listingId: string
  ): Promise<{ listing: Listing; property: Property } | null> {
    const listing = await this.getListingById(listingId)
    if (!listing) return null

    const property = await this.getPropertyById(listing.propertyId)
    if (!property) return null

    return { listing, property }
  },

  // Records a listing view for analytics. Routes through the `recordListingView`
  // Cloud Function (App Check enforced) so the same server-side code path handles
  // both authenticated and anonymous web visitors. Dedupe is one-per-day, keyed
  // on uid when signed in and on a persistent localStorage clientId otherwise.
  // Fire-and-forget: caller wraps in .catch() and swallows failures.
  async recordListingView(listingId: string): Promise<void> {
    const callable = httpsCallable<
      { listingId: string; clientId: string },
      { incremented: boolean; reason?: string }
    >(functions, 'recordListingView')
    await callable({ listingId, clientId: getOrCreateClientId() })
  },

  // ADR-051: Apariciones and Vistas, grouped, to the one server counter both
  // apps use. Guests count too; the server decides what counts. App Check is
  // attached when the browser has it, and is not required. Callers swallow
  // failures (lib/listingCounts.ts retries once).
  async recordListingCounts(events: Array<{ listingId: string; kind: 'shown' | 'seen' | 'whatsapp'; via?: string }>): Promise<void> {
    if (events.length === 0) return
    // ADR-058: the browser's place only when it already has location permission;
    // the server turns it into a district and drops it.
    const { browserPlace } = await import('@/lib/browserPlace')
    // Only for someone not signed in: a place is never recorded next to an account (ADR-058).
    let signedIn = true
    try {
      const firebase = await import('@/lib/firebase')
      // Wait until the saved sign-in is restored, or a returning person reads as a guest (web 4 #6).
      await firebase.auth?.authStateReady?.()
      signedIn = Boolean(firebase.auth?.currentUser)
    } catch {
      signedIn = true // unknown: send no place
    }
    const point = !signedIn && events.some((e) => e.kind === 'seen') ? await browserPlace() : null
    // DISC-02 (newExplorar): the district is worked out here, in the browser,
    // and only the district — or "outside Piura" — is sent; never the point.
    const place = point && (await explorarSwitchOn()) ? await placeInBrowser(point) : point
    const callable = httpsCallable<
      { deviceId: string; platform: 'web'; events: typeof events; place?: { lat: number; lng: number } | { district: string } | { outside: true } },
      { counted: { shown: number; seen: number } }
    >(functions, 'recordListingCounts')
    await callable({ deviceId: getOrCreateClientId(), platform: 'web', events, ...(place ? { place } : {}) })
  },

  // ADR-058 R6: one map search — the side, the price filter in soles, the districts on screen.
  // PUB-38: `filters` (the map's other filters) ride along unchanged in both forms.
  async recordMapSearch(search: { side: 'venta' | 'alquiler' | 'ambos'; priceMin: number | null; priceMax: number | null; points: Array<{ lat: number; lng: number }>; filters?: SearchFilters }): Promise<void> {
    if (search.points.length === 0) return
    const callable = httpsCallable(functions, 'recordListingCounts')
    if (await explorarSwitchOn()) {
      // DISC-02: the districts under the screen, found here; the points stay
      // in the browser (their middle is where the map was moved to — after
      // Mi ubicación, the person).
      const { loadDistricts, districtsOfPoints } = await import('@/lib/map/browserDistrict')
      const districts = districtsOfPoints(await loadDistricts(), search.points)
      if (districts.length === 0) return
      await callable({ deviceId: getOrCreateClientId(), platform: 'web', events: [], search: { side: search.side, priceMin: search.priceMin, priceMax: search.priceMax, districts, ...(search.filters ? { filters: search.filters } : {}) } })
      return
    }
    await callable({ deviceId: getOrCreateClientId(), platform: 'web', events: [], search })
  },

  // ADR-051: an owner's lifetime Apariciones, per listing, in one query by
  // owner (listingTotals is readable by the owner only). A listing nobody has
  // seen yet has no record — reading it alone is refused by the rules — so it
  // is simply absent here, which callers read as 0. A failed read throws, so
  // the page shows "—" rather than a false 0.
  async getOwnerApariciones(ownerId: string): Promise<Record<string, number>> {
    const snap = await getDocs(query(collection(db, 'listingTotals'), where('ownerId', '==', ownerId)))
    const out: Record<string, number> = {}
    for (const d of snap.docs) {
      const shown = d.data()['shown']
      out[d.id] = typeof shown === 'number' ? shown : 0
    }
    return out
  },

  async updateListingStatus(
    listingId: string,
    status: Listing['status']
  ): Promise<void> {
    await updateDoc(doc(db, 'listings', listingId), {
      status,
      updatedAt: serverTimestamp(),
    })
  },

  async deactivateListing(listingId: string): Promise<void> {
    await this.updateListingStatus(listingId, 'deactivated')
  },

  async activateListing(listingId: string): Promise<void> {
    const now = new Date()
    const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) // 30 days

    await updateDoc(doc(db, 'listings', listingId), {
      status: 'active',
      publishedAt: serverTimestamp(),
      expiresAt,
      updatedAt: serverTimestamp(),
    })
  },

  async createProperty(
    data: Omit<Property, 'id' | 'updatedAt'>
  ): Promise<string> {
    const propertyId = `property_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    const cleaned = stripUndefined(data as unknown as Record<string, unknown>)
    await setDoc(doc(db, 'properties', propertyId), {
      ...cleaned,
      updatedAt: serverTimestamp(),
    })
    return propertyId
  },

  /**
   * Saves a NEW property and its listing together, all or nothing (ADR-043).
   *
   * Both ids come from the draft's publish identity, so a retry targets the
   * same two documents. A transaction rather than a plain batch, on purpose:
   * if an earlier attempt already landed (its reply was lost, or it timed out
   * on our side and committed later), this one reads the listing, finds it,
   * and writes NOTHING. A blind rewrite would reset the counters and, for a
   * listing that hides its address, put the exact street back on the public
   * property after the server had already masked it.
   *
   * `onStage('read')` fires once the existence check is done.
   *
   * `draftHash` (see lib/draftHash) is stored on the listing as
   * `publishDraftHash`. When the listing already exists, `sameContent` says
   * whether it was saved from this same version of the draft; false means
   * the person changed the draft after an earlier attempt landed late, and
   * those changes are NOT in the listing.
   */
  async publishPropertyAndListing(
    ids: { propertyId: string; listingId: string },
    property: Omit<Property, 'id' | 'updatedAt'>,
    listing: Omit<Listing, 'id' | 'createdAt' | 'updatedAt' | 'viewCount'>,
    onStage?: (stage: 'read') => void,
    draftHash?: string,
  ): Promise<{ alreadyPublished: boolean; sameContent: boolean }> {
    const propertyRef = doc(db, 'properties', ids.propertyId)
    const listingRef = doc(db, 'listings', ids.listingId)
    const cleanedProperty = stripUndefined(property as unknown as Record<string, unknown>)
    const cleanedListing = stripUndefined(listing as unknown as Record<string, unknown>)

    return runTransaction(db, async (tx) => {
      const existingListing = await tx.get(listingRef)
      if (existingListing.exists()) {
        if (existingListing.data()?.['ownerId'] !== listing.ownerId) {
          throw new Error('publish-id-taken')
        }
        onStage?.('read')
        const stored = existingListing.data()?.['publishDraftHash']
        // A listing without a fingerprint cannot be compared; take it as ours.
        const sameContent = stored === undefined || draftHash === undefined || stored === draftHash
        return { alreadyPublished: true, sameContent }
      }
      const existingProperty = await tx.get(propertyRef)
      if (
        existingProperty.exists() &&
        existingProperty.data()?.['listedByUserId'] !== property.listedByUserId
      ) {
        throw new Error('publish-id-taken')
      }
      onStage?.('read')
      tx.set(propertyRef, { ...cleanedProperty, updatedAt: serverTimestamp() })
      tx.set(listingRef, {
        ...cleanedListing,
        createdFrom: 'web',
        // The platform that published it, on every new listing (B2,
        // 2026-11-22); the app writes 'android' / 'ios'.
        platform: 'web',
        ...(draftHash ? { publishDraftHash: draftHash } : {}),
        viewCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return { alreadyPublished: false, sameContent: true }
    })
  },

  async updateProperty(
    propertyId: string,
    data: Partial<Property>
  ): Promise<void> {
    const { id: _id, ...rest } = data
    const cleaned = stripUndefined(rest as unknown as Record<string, unknown>)
    await updateDoc(doc(db, 'properties', propertyId), {
      ...cleaned,
      updatedAt: serverTimestamp(),
    })
  },

  async createListing(
    data: Omit<Listing, 'id' | 'createdAt' | 'updatedAt' | 'viewCount'>
  ): Promise<string> {
    const listingId = `listing_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    const cleaned = stripUndefined(data as unknown as Record<string, unknown>)
    await setDoc(doc(db, 'listings', listingId), {
      ...cleaned,
      // Which app created the listing (map plan step 1, ADR-031); the app
      // writes 'ios' / 'android'. Accepted by the rules on create.
      createdFrom: 'web',
      // B2 (2026-11-22): the publishing platform, on every new listing.
      platform: 'web',
      viewCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return listingId
  },

  async updateListing(
    listingId: string,
    data: Partial<Listing>
  ): Promise<void> {
    const { id: _id, ...rest } = data
    const cleaned = stripUndefined(rest as unknown as Record<string, unknown>)
    await updateDoc(doc(db, 'listings', listingId), {
      ...cleaned,
      updatedAt: serverTimestamp(),
    })
  },

  async deleteListing(listingId: string): Promise<void> {
    await deleteDoc(doc(db, 'listings', listingId))
  },

  async deleteProperty(propertyId: string): Promise<void> {
    await deleteDoc(doc(db, 'properties', propertyId))
  },

  async submitRealtorApplication(
    userId: string,
    data: {
      fullName: string
      phone: string
      email: string
      businessName: string
      yearsExperience: number
      serviceZones: string[]
      motivation: string
      // DISC-23 (Soy asesor, step 1). The MVCS number stays on the
      // application only — never on users/{uid}, which others can read.
      experienceRange?: 'lt1' | '1to5' | 'gt5'
      mvcsNumber?: string
      worksWith?: 'independent' | 'inmobiliaria'
      inmRuc?: string
    }
  ): Promise<void> {
    const batch = writeBatch(db)

    // 1. Create realtorApplications/{userId} document
    const applicationRef = doc(db, 'realtorApplications', userId)
    batch.set(applicationRef, {
      userId,
      fullName: data.fullName,
      phone: data.phone,
      email: data.email,
      businessName: data.businessName,
      yearsExperience: data.yearsExperience,
      serviceZones: data.serviceZones,
      motivation: data.motivation,
      ...(data.experienceRange ? { experienceRange: data.experienceRange } : {}),
      ...(data.mvcsNumber ? { mvcsNumber: data.mvcsNumber } : {}),
      ...(data.worksWith ? { worksWith: data.worksWith } : {}),
      ...(data.worksWith === 'inmobiliaria' && data.inmRuc ? { inmRuc: data.inmRuc } : {}),
      status: 'pending',
      submittedAt: serverTimestamp(),
    })

    // 2. Update users/{userId} with application status + denormalized realtor data
    const userRef = doc(db, 'users', userId)
    batch.update(userRef, {
      realtorApplicationStatus: 'pending',
      realtorApplicationDate: serverTimestamp(),
      realtorBusinessName: data.businessName,
      realtorYearsExperience: data.yearsExperience,
      realtorServiceZones: data.serviceZones,
      updatedAt: serverTimestamp(),
    })

    await batch.commit()
  },

  async getUserRealtorApplication(
    userId: string
  ): Promise<RealtorApplication | null> {
    const snap = await getDoc(doc(db, 'realtorApplications', userId))
    if (!snap.exists()) return null

    const data = snap.data() as Record<string, unknown>
    return {
      id: snap.id,
      userId: data['userId'] as string,
      fullName: data['fullName'] as string,
      phone: data['phone'] as string,
      email: data['email'] as string,
      businessName: (data['businessName'] as string) ?? '',
      yearsExperience: (data['yearsExperience'] as number) ?? 0,
      serviceZones: (data['serviceZones'] as string[]) ?? [],
      motivation: data['motivation'] as string,
      ...soyAsesorFieldsOf(data),
      status: (data['status'] as RealtorApplication['status']) ?? 'pending',
      submittedAt: toDate(data['submittedAt']),
      reviewedAt: data['reviewedAt'] ? toDate(data['reviewedAt']) : undefined,
      reviewedBy: data['reviewedBy'] as string | undefined,
    }
  },

  async getAllRealtorApplications(
    statusFilter?: RealtorApplication['status']
  ): Promise<RealtorApplication[]> {
    const constraints = [
      ...(statusFilter ? [where('status', '==', statusFilter)] : []),
      orderBy('submittedAt', 'desc'),
    ]
    const q = query(collection(db, 'realtorApplications'), ...constraints)
    const snapshot = await getDocs(q)

    return snapshot.docs.map((d) => {
      const data = d.data() as Record<string, unknown>
      return {
        id: d.id,
        userId: data['userId'] as string,
        fullName: data['fullName'] as string,
        phone: data['phone'] as string,
        email: data['email'] as string,
        businessName: (data['businessName'] as string) ?? '',
        yearsExperience: (data['yearsExperience'] as number) ?? 0,
        serviceZones: (data['serviceZones'] as string[]) ?? [],
        motivation: data['motivation'] as string,
        ...soyAsesorFieldsOf(data),
        status: (data['status'] as RealtorApplication['status']) ?? 'pending',
        submittedAt: toDate(data['submittedAt']),
        reviewedAt: data['reviewedAt'] ? toDate(data['reviewedAt']) : undefined,
        reviewedBy: data['reviewedBy'] as string | undefined,
      }
    })
  },

  async approveRealtorApplication(
    userId: string,
    reviewerId: string
  ): Promise<void> {
    const batch = writeBatch(db)

    batch.update(doc(db, 'users', userId), {
      isVerifiedRealtor: true,
      realtorApplicationStatus: 'approved',
      updatedAt: serverTimestamp(),
    })

    batch.update(doc(db, 'realtorApplications', userId), {
      status: 'approved',
      reviewedAt: serverTimestamp(),
      reviewedBy: reviewerId,
    })

    await batch.commit()
  },

  async rejectRealtorApplication(
    userId: string,
    reviewerId: string
  ): Promise<void> {
    const batch = writeBatch(db)

    batch.update(doc(db, 'users', userId), {
      realtorApplicationStatus: 'rejected',
      updatedAt: serverTimestamp(),
    })

    batch.update(doc(db, 'realtorApplications', userId), {
      status: 'rejected',
      reviewedAt: serverTimestamp(),
      reviewedBy: reviewerId,
    })

    await batch.commit()
  },

  // =========================================================================
  // REALTOR LEADS
  // =========================================================================

  async getAvailableLeads(currentUserId?: string): Promise<ListingWithProperty[]> {
    const q = query(
      collection(db, 'listings'),
      where('status', '==', 'active'),
      where('wantsRealtorHelp', '==', true),
      orderBy('boostScore', 'desc'),
      orderBy('publishedAt', 'desc'),
    )
    const snapshot = await getDocs(q)
    const listings = snapshot.docs.map((d) =>
      listingFromDoc(d.id, d.data() as Record<string, unknown>)
    )

    // Filter out listings where all claim slots are full
    const openListings = listings.filter(
      (l) => l.currentClaimsCount < l.maxRealtors,
    )

    // If we have a current user, exclude listings they already claimed
    let filteredListings = openListings
    if (currentUserId) {
      const claimsQuery = query(
        collection(db, 'realtorClaims'),
        where('realtorId', '==', currentUserId),
      )
      const claimsSnapshot = await getDocs(claimsQuery)
      const claimedListingIds = new Set(
        claimsSnapshot.docs.map((d) => (d.data() as Record<string, unknown>)['listingId'] as string),
      )
      filteredListings = openListings.filter((l) => !claimedListingIds.has(l.id))
    }

    // Batch-fetch unique properties
    const propertyIds = [...new Set(filteredListings.map((l) => l.propertyId))]
    const propertyDocs = await Promise.all(
      propertyIds.map((id) => getDoc(doc(db, 'properties', id)))
    )
    const propertyMap = new Map<string, Property>()
    for (const snap of propertyDocs) {
      if (snap.exists()) {
        propertyMap.set(
          snap.id,
          propertyFromDoc(snap.id, snap.data() as Record<string, unknown>)
        )
      }
    }

    return filteredListings
      .filter((l) => propertyMap.has(l.propertyId))
      .map((listing) => ({
        listing,
        property: propertyMap.get(listing.propertyId)!,
      }))
  },

  async createRealtorClaim(data: {
    listingId: string
    realtorId: string
    listingOwnerId: string
    realtorName: string
    realtorPhone: string
    realtorBusinessName: string
  }): Promise<void> {
    // Server-authoritative claim: the claimOpportunity Cloud Function enforces
    // verified-realtor, opt-in, active, capacity, dedupe and the monthly limit
    // atomically. Only the listingId is sent — the caller and realtor identity
    // are derived server-side. The old client transaction is disabled by the
    // Firestore rules (claims + currentClaimsCount are server-only).
    const claim = httpsCallable(functions, 'claimOpportunity')
    try {
      await claim({ listingId: data.listingId })
    } catch (err) {
      logClaimAttempt(data.listingId, claimResultFromError(err))
      throw new Error(mapClaimError(err))
    }
    logClaimAttempt(data.listingId, 'ok')
  },

  async getClaimedLeadsWithDetails(
    realtorId: string
  ): Promise<{ claim: RealtorClaim; listing: Listing; property: Property }[]> {
    const q = query(
      collection(db, 'realtorClaims'),
      where('realtorId', '==', realtorId),
      orderBy('claimedAt', 'desc'),
    )
    const snapshot = await getDocs(q)
    const claims: RealtorClaim[] = snapshot.docs.map((d) => {
      const data = d.data() as Record<string, unknown>
      return realtorClaimFromDoc(d.id, data)
    })

    if (claims.length === 0) return []

    // Batch-fetch listings
    const listingIds = [...new Set(claims.map((c) => c.listingId))]
    const listingDocs = await Promise.all(
      listingIds.map((id) => getDoc(doc(db, 'listings', id)))
    )
    const listingMap = new Map<string, Listing>()
    for (const snap of listingDocs) {
      if (snap.exists()) {
        listingMap.set(snap.id, listingFromDoc(snap.id, snap.data() as Record<string, unknown>))
      }
    }

    // Batch-fetch properties
    const propertyIds = [...new Set(
      [...listingMap.values()].map((l) => l.propertyId)
    )]
    const propertyDocs = await Promise.all(
      propertyIds.map((id) => getDoc(doc(db, 'properties', id)))
    )
    const propertyMap = new Map<string, Property>()
    for (const snap of propertyDocs) {
      if (snap.exists()) {
        propertyMap.set(snap.id, propertyFromDoc(snap.id, snap.data() as Record<string, unknown>))
      }
    }

    return claims
      .filter((c) => listingMap.has(c.listingId))
      .filter((c) => propertyMap.has(listingMap.get(c.listingId)!.propertyId))
      .map((claim) => {
        const listing = listingMap.get(claim.listingId)!
        const property = propertyMap.get(listing.propertyId)!
        return { claim, listing, property }
      })
  },

  /** PUB-16: every offer on the owner's listings, in one read (the rule allows listingOwnerId == uid). */
  async getClaimsForOwner(listingOwnerId: string): Promise<RealtorClaim[]> {
    const q = query(
      collection(db, 'realtorClaims'),
      where('listingOwnerId', '==', listingOwnerId),
    )
    const snapshot = await getDocs(q)
    return snapshot.docs.map((d) => realtorClaimFromDoc(d.id, d.data() as Record<string, unknown>))
  },

  async getClaimsForListing(
    listingOwnerId: string,
    listingId: string,
  ): Promise<RealtorClaim[]> {
    // Security rule requires listingOwnerId match on read
    const q = query(
      collection(db, 'realtorClaims'),
      where('listingOwnerId', '==', listingOwnerId),
    )
    const snapshot = await getDocs(q)
    const allClaims = snapshot.docs.map((d) => {
      const data = d.data() as Record<string, unknown>
      return realtorClaimFromDoc(d.id, data)
    })
    // Filter by listingId client-side
    return allClaims.filter((c) => c.listingId === listingId)
  },

  async assignRealtorToListing(
    listingId: string,
    realtorId: string,
    realtorPhone: string,
  ): Promise<void> {
    await updateDoc(doc(db, 'listings', listingId), {
      assignedRealtorId: realtorId,
      assignedRealtorPhoneNumber: realtorPhone,
      assignmentStatus: 'pending_acceptance',
      updatedAt: serverTimestamp(),
    })
  },

  async acceptAssignment(listingId: string): Promise<void> {
    await updateDoc(doc(db, 'listings', listingId), {
      assignmentStatus: 'accepted',
      updatedAt: serverTimestamp(),
    })
  },

  async declineAssignment(
    listingId: string,
    currentDeclinedIds: string[],
    agentId: string,
  ): Promise<void> {
    await updateDoc(doc(db, 'listings', listingId), {
      assignedRealtorId: null,
      assignedRealtorPhoneNumber: null,
      assignmentStatus: null,
      declinedRealtorIds: [...currentDeclinedIds, agentId],
      updatedAt: serverTimestamp(),
    })
  },

  async unassignRealtor(listingId: string): Promise<void> {
    const { deleteField } = await import('firebase/firestore')
    await updateDoc(doc(db, 'listings', listingId), {
      assignedRealtorId: deleteField(),
      assignedRealtorPhoneNumber: deleteField(),
      assignmentStatus: deleteField(),
      updatedAt: serverTimestamp(),
    })
  },

  getClaimStatus(
    user: { claimsThisMonth: number; claimMonth: string },
  ): { canClaim: boolean; remaining: number; limit: number } {
    const now = new Date()
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const monthlyLimit = 5

    if (user.claimMonth !== currentMonth) {
      return { canClaim: true, remaining: monthlyLimit, limit: monthlyLimit }
    }

    const remaining = Math.max(0, monthlyLimit - user.claimsThisMonth)
    return {
      canClaim: user.claimsThisMonth < monthlyLimit,
      remaining,
      limit: monthlyLimit,
    }
  },
}

function realtorClaimFromDoc(id: string, data: Record<string, unknown>): RealtorClaim {
  return {
    id,
    listingId: data['listingId'] as string,
    realtorId: data['realtorId'] as string,
    listingOwnerId: (data['listingOwnerId'] as string) ?? '',
    claimedAt: toDate(data['claimedAt']),
    claimMonth: data['claimMonth'] as string,
    realtorName: data['realtorName'] as string,
    realtorPhone: data['realtorPhone'] as string,
    realtorBusinessName: (data['realtorBusinessName'] as string) ?? '',
    ownerContacted: (data['ownerContacted'] as boolean) ?? false,
    assignedByOwner: (data['assignedByOwner'] as boolean) ?? false,
  }
}

/** DISC-02's switch, read once a minute (lib/capabilitySwitches). */
async function explorarSwitchOn(): Promise<boolean> {
  try {
    const [{ readCapabilitySwitches, isSwitchOn }, { EXPLORAR_SWITCH }] = await Promise.all([
      import('@/lib/capabilitySwitches'),
      import('@/lib/map/explorar'),
    ])
    return isSwitchOn(await readCapabilitySwitches(), EXPLORAR_SWITCH)
  } catch {
    return false
  }
}

/** A point as a district (or outside Piura), worked out in the browser; null when the outlines cannot be read. */
async function placeInBrowser(p: { lat: number; lng: number }): Promise<{ district: string } | { outside: true } | null> {
  try {
    const { loadDistricts, placeOfPoint } = await import('@/lib/map/browserDistrict')
    return placeOfPoint(await loadDistricts(), p.lat, p.lng)
  } catch {
    return null
  }
}
