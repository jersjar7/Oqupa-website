// The two documents a new listing is published as (ADR-043): the property
// (the physical home) and the listing (the advertisement). Built once the
// photo keys are known. Shared by the older wizard (WizardStep5) and the
// concept wizard (PUB-08, /publicar), so both write exactly the same shape.
import type { ListingDoc, PropertyDoc, PublishMedia } from '@/services/publishService'
import type { ListingFormData } from '@/stores/listingFormStore'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import type { User } from '@/types/user'
import type { Currency } from '@/types/enums'
import type { attributionForListing } from '@/lib/attribution'
import { AGENTS_WHEN_TURNED_ON } from '@/lib/agentHelp'

export interface PublishDocsInput {
  user: User
  data: ListingFormData
  price: { amount: number; currency: Currency }
  propertyId: string
  media: PublishMedia
  now: Date
  expiresAt: Date
  arrivedFrom: ReturnType<typeof attributionForListing>
  /**
   * "¿Quieres ayuda de asesores?" on Paso 4 (ADR-071 #7, PUB-00). The older
   * wizard always sends false (ADR-043 D10: help offered afterwards).
   */
  wantsRealtorHelp: boolean
}

export function normalizedAddressOf(d: Pick<ListingFormData, 'calle' | 'urbanizacion' | 'distrito' | 'provincia' | 'departamento'>): string {
  return `${d.calle}${d.urbanizacion ? ', ' + d.urbanizacion : ''}, ${d.distrito}, ${d.provincia}, ${d.departamento}`
}

export function buildPublishDocs({
  user, data, price, propertyId, media, now, expiresAt, arrivedFrom, wantsRealtorHelp,
}: PublishDocsInput): { property: PropertyDoc; listing: ListingDoc } {
  const mediaDoc = {
    propertyPhotoUrls: media.photoKeys,
    photoKeys: media.photoKeys,
    photoBlurHashes: media.blurHashes,
    ...(media.microThumb ? { primaryPhotoMicroThumb: media.microThumb } : {}),
  }
  const property: PropertyDoc = {
    listedByUserId: user.id,
    propertyType: data.propertyType as Property['propertyType'],
    operationType: data.operationType as Property['operationType'],
    ...(data.operationType === 'alquiler' && data.rentalDurationType
      ? { rentalDurationType: data.rentalDurationType as Property['rentalDurationType'] }
      : {}),
    specs: {
      totalAreaInSquareMeters: data.totalAreaInSquareMeters!,
      bedroomCount: data.bedroomCount ?? undefined,
      bathroomCount: data.bathroomCount ?? undefined,
      availableParkingSpaces: data.availableParkingSpaces,
      propertyAmenities: data.propertyAmenities,
      ...(data.propertyType === 'habitacion' ? { hasPrivateBathroom: data.hasPrivateBathroom } : {}),
    },
    location: {
      latitude: data.latitude!,
      longitude: data.longitude!,
      calle: data.calle,
      urbanizacion: data.urbanizacion,
      distrito: data.distrito,
      provincia: data.provincia,
      departamento: data.departamento,
      countryIsoCode: 'PE',
    },
    currentPrice: { amount: price.amount, currency: price.currency },
    normalizedAddress: normalizedAddressOf(data),
    media: mediaDoc,
    isAvailable: true,
  }
  const listing: ListingDoc = {
    role: data.role as Listing['role'],
    ownerId: user.id,
    propertyId,
    description: data.description,
    price: { amount: price.amount, currency: price.currency },
    contactInfo: user.contactInfo,
    status: 'active' as const,
    publishedAt: now,
    expiresAt,
    media: mediaDoc,
    wantsRealtorHelp,
    maxRealtors: AGENTS_WHEN_TURNED_ON,
    currentClaimsCount: 0,
    contactClickCount: 0,
    operationType: data.operationType as Listing['operationType'],
    isBoosted: false,
    boostScore: 1,
    showExactLocation: data.showExactLocation,
    // Owner identity copied onto the listing (ADR-015 Phase 3.3) so
    // rendering a listing card needs no read of the owner's user record.
    // Phase 4 makes those records private; without this the publisher
    // name, photo and verified badge would vanish from every card.
    ...(user.name ? { ownerDisplayName: user.name } : {}),
    // The photo key first, then the old photoUrl: the rule owner-identity.js keeps on every listing (PRO-12 review).
    ...((user.photoKey || user.photoUrl) ? { ownerPhotoKey: user.photoKey || user.photoUrl } : {}),
    ownerIsVerified: Boolean(user.isPhoneVerified || user.isIdentityVerified),
    ownerMemberSinceYear: user.createdAt.getFullYear(),
    // How this person first found Oqupa, carried from their first visit.
    //
    // This is the only durable answer to "did paid advertising produce a
    // listing?". Meta's own reporting cannot answer it — it credits a
    // conversion only when it recognises the browser, which ad blockers,
    // Safari and iOS increasingly prevent. Stamping it on the listing
    // means the answer lives in our own database and survives whatever
    // Meta can or cannot see.
    //
    // Campaign labels and a timestamp only; no personal data. Absent for
    // anyone whose browser blocks local storage, which is expected and
    // must never block a publish.
    ...(arrivedFrom ? { attribution: arrivedFrom } : {}),
  }
  return { property, listing }
}
