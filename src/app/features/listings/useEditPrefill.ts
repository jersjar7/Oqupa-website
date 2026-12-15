// Opening a listing for editing: read it, load it into the form store, and
// read it again when the server refused a save as out of date. Shared by the
// older wizard's EditListingPage and PUB-04b's Editar (moved here unchanged).
import { useEffect, useRef, useState } from 'react'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useListingDetails } from '@/hooks/useListings'
import { firestoreService } from '@/services/firestoreService'
import { expectedFromListing } from './editListingSave'

export function useEditPrefill(id: string | undefined) {
  const { data: result, isLoading, error, refetch } = useListingDetails(id)
  const { updateData, setStep, startEdit } = useListingFormStore()
  const [initialized, setInitialized] = useState(false)

  // The server refused the save because the listing changed meanwhile
  // ("Alguien cambió esto…", PUB-03/PUB-04): read it again, then load the
  // fresh one into the form. Only a request made while this page is open
  // counts — the token only ever goes up, so its value at mount is ignored.
  const reloadToken = useListingFormStore((s) => s.editReloadToken)
  const seenReloadToken = useRef(reloadToken)
  useEffect(() => {
    if (reloadToken === seenReloadToken.current) return
    seenReloadToken.current = reloadToken
    let cancelled = false
    void Promise.resolve(refetch?.()).finally(() => {
      if (!cancelled) setInitialized(false)
    })
    return () => {
      cancelled = true
    }
  }, [reloadToken]) // eslint-disable-line react-hooks/exhaustive-deps

  // Pre-fill form with existing data.
  //
  // For a listing that hides its exact location, the public property document
  // holds only the blurred point (ADR-015 Phase 2). Pre-filling from it would
  // show the owner a pin 100-350m from their own house, and inviting them to
  // "correct" a position that is deliberately wrong is how a real address gets
  // lost. Read the true values from the owner-only record instead; anyone who
  // is not the owner gets null and never reaches this page anyway.
  useEffect(() => {
    if (!result || initialized) return

    const { listing, property } = result
    let cancelled = false

    async function prefill() {
      const trueLocation = listing.showExactLocation
        ? null
        : await firestoreService.getPrivatePropertyLocation(property.id)
      if (cancelled) return
      applyPrefill(trueLocation)
    }

    function applyPrefill(trueLocation: {
      latitude: number
      longitude: number
      calle: string
    } | null) {
    // In memory only: the unfinished new-listing draft and its photos stay
    // stored, untouched (hostile review 2026-11-02 #3).
    startEdit(listing.id, property.id)
    updateData({
      propertyType: property.propertyType,
      operationType: property.operationType,
      rentalDurationType: property.rentalDurationType || '',
      hasPrivateBathroom: property.specs?.hasPrivateBathroom ?? false,
      role: listing.role,
      description: listing.description,
      totalAreaInSquareMeters: property.specs.totalAreaInSquareMeters,
      bedroomCount: property.specs.bedroomCount ?? null,
      bathroomCount: property.specs.bathroomCount ?? null,
      availableParkingSpaces: property.specs.availableParkingSpaces,
      propertyAmenities: property.specs.propertyAmenities,
      latitude: trueLocation?.latitude ?? property.location.latitude,
      longitude: trueLocation?.longitude ?? property.location.longitude,
      calle: trueLocation?.calle ?? property.location.calle,
      // Both must be loaded, never left at the new-listing defaults: saving
      // writes them back. Missing, every edit of a hidden-address listing
      // published the real address, and every edit erased the urbanización.
      urbanizacion: property.location.urbanizacion ?? '',
      showExactLocation: listing.showExactLocation !== false,
      hiddenAddress: trueLocation
        ? {
            publicLatitude: property.location.latitude,
            publicLongitude: property.location.longitude,
            trueLatitude: trueLocation.latitude,
            trueLongitude: trueLocation.longitude,
            trueCalle: trueLocation.calle,
          }
        : null,
      distrito: property.location.distrito,
      provincia: property.location.provincia,
      departamento: property.location.departamento,
      existingPhotoUrls: property.media.photoKeys ?? property.media.propertyPhotoUrls,
      existingPhotoBlurHashes: property.media.photoBlurHashes ?? [],
      originalCoverMicroThumb: property.media.primaryPhotoMicroThumb ?? '',
      originalExistingPhotoUrls:
        property.media.photoKeys ?? property.media.propertyPhotoUrls,
      photos: [],
      amount: listing.price.amount,
      currency: listing.price.currency,
      wantsRealtorHelp: listing.wantsRealtorHelp,
      maxRealtors: listing.maxRealtors,
    })
    // As loaded: new limits apply only to what the owner changes (review #6).
    useListingFormStore.getState().markEditBaseline()
    // The version and description the gateway's stale-edit check compares
    // (PUB-03/PUB-04), the contact note the listing already has, and a
    // fingerprint of everything else this form writes.
    useListingFormStore.getState().setEditExpected(expectedFromListing(listing, property))
    setStep(1)
    setInitialized(true)
    }

    void prefill()
    return () => {
      cancelled = true
    }
  }, [result, initialized]) // eslint-disable-line react-hooks/exhaustive-deps

  return { result, isLoading, error, initialized }
}
