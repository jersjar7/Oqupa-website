import type { ContactInfo } from './user'
import type { Currency, ListingRole, ListingStatus, OperationType } from './enums'

export interface Price {
  amount: number
  currency: Currency
}

export interface Media {
  propertyPhotoUrls: string[]
  photoKeys?: string[]
  thumbnailPhotoUrls?: string[]
  photoBlurHashes?: string[]
  primaryPhotoMicroThumb?: string
}

// Matches Firestore `listings/{id}` document schema
export interface Listing {
  id: string
  role: ListingRole
  ownerId: string
  propertyId: string
  description: string
  operationType: OperationType
  price: Price
  contactInfo?: ContactInfo
  status: ListingStatus
  viewCount: number
  contactClickCount: number
  createdAt: Date
  publishedAt?: Date
  expiresAt?: Date
  updatedAt: Date
  media: Media

  // Realtor help fields
  wantsRealtorHelp: boolean
  maxRealtors: number // 1, 3, 5, 10, or 999
  currentClaimsCount: number

  // Assignment fields
  assignedRealtorId?: string
  assignedRealtorPhoneNumber?: string
  assignmentStatus?: 'pending_acceptance' | 'accepted'
  declinedRealtorIds?: string[]

  // A company listing (ACC-05): its inmobiliaria, and who answers its buyers
  // (`representation.uid`). null = nobody yet — "sin asesor" (03 §2.2):
  // no contact, the page says the inmobiliaria is choosing.
  inmId?: string
  representationUid?: string | null

  // Boost fields
  isBoosted: boolean
  boostedUntil?: Date
  boostTier?: 'sevenDays' | 'fifteenDays' | 'thirtyDays'
  boostScore: number

  // Owner identity, denormalised onto the listing (ADR-015 Phase 3.3) so a
  // card never needs the owner's user record — which is private (B6).
  // Stamped at creation by the server; kept current on profile edits.
  ownerDisplayName?: string
  ownerPhotoKey?: string
  ownerIsVerified?: boolean
  ownerMemberSinceYear?: number

  /** Which app created the listing (map plan step 1). Absent on older listings. */
  createdFrom?: 'ios' | 'android' | 'web'
  /** The platform that published the listing (B2, 2026-11-22). */
  platform?: 'ios' | 'android' | 'web'

  // Location privacy fields
  showExactLocation: boolean
  displayLatitude?: number
  displayLongitude?: number

  /**
   * Counts every change (platform spec 01 §2; missing = 0). The command
   * gateway compares it to refuse an edit made over someone else's
   * ("Alguien cambió esto…"). Server-written only.
   */
  version?: number
  /**
   * Reservada (LST-12, ADR-071): beside the stored status, which stays
   * 'active'. Absent = available. Server-written only; read it through
   * lib/listingStatusWord.ts.
   */
  availability?: 'available' | 'reserved'
  /** LST-12: when it became Reservada, and when the publisher last said it still is. Server-written only. */
  reservedAt?: Date
  reservedConfirmedAt?: Date
  /**
   * PUB-23: the last time the publisher answered «¿Sigue disponible?» on a
   * shared house (app, website or the email's SÍ). Server-written only.
   */
  availabilityConfirmedAt?: Date
  /** The seller's contact note, kept by the server when it strips `contactInfo` (ADR-015 Phase 5). */
  contactNotes?: string
  /**
   * LST-04: the asesor's MVCS registry number, copied on by the server only
   * once Oqupa confirmed it. Read-only: the rules refuse it from any client,
   * and the publish path's ListingDoc leaves it out.
   */
  asesorMvcs?: string
  /**
   * RE-01 (TEAM-06): the Oqupa team took this listing down (`moderationHold`
   * with at least one case). Server-written only — the rules refuse it from
   * any client and no write path sends it. `reason` is the code the owner
   * reads as a sentence (heldListingWords.ts).
   */
  moderationHold?: { reason: string | null }
  /**
   * LST-02: the house this offer is on (server-written; ADR-094). Several
   * offers on one house show as one pin with «Lo ofrecen N» (DISC-37).
   */
  houseId?: string
  /** LST-03: false once the offer was taken off its shared pin (02 §4.2). */
  onSharedPin?: boolean
}

// Firestore document shape
export interface ListingFirestoreDoc {
  role: string
  ownerId: string
  propertyId: string
  description: string
  price: {
    amount: number
    currency: string
  }
  contactInfo?: {
    whatsappPhoneNumber: string
    countryCode: string
    preferredContactTimeSlot: string
    additionalContactNotes?: string
  }
  status: string
  viewCount: number
  contactClickCount?: number
  createdAt: unknown // Firestore Timestamp
  publishedAt?: unknown
  expiresAt?: unknown
  updatedAt: unknown
  media: {
    propertyPhotoUrls: string[]
    photoKeys?: string[]
    thumbnailPhotoUrls?: string[]
    photoBlurHashes?: string[]
    primaryPhotoMicroThumb?: string
  }
  wantsRealtorHelp: boolean
  maxRealtors: number
  currentClaimsCount: number
  assignedRealtorId?: string
  assignedRealtorPhoneNumber?: string
  assignmentStatus?: string
  declinedRealtorIds?: string[]
  isBoosted?: boolean
  boostedUntil?: unknown // Firestore Timestamp
  boostTier?: string
  boostScore?: number
  showExactLocation?: boolean
  displayLatitude?: number
  displayLongitude?: number
}
