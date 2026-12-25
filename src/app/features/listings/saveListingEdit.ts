// Saving an edit of a listing — the one engine both edit screens use: the
// older wizard's last page (WizardStep5) and PUB-04b's Editar (/publicar's
// sections on one page). Moved here unchanged from WizardStep5 so the two can
// never drift apart.
//
// PUB-03/PUB-04: with the server's `commandGateway` switch on, the
// description goes through the gateway FIRST — before any upload or direct
// write — so a refusal leaves the listing as it was (Actividad records it
// "desde la web", with Deshacer). Everything else keeps the direct write, which
// the server's backstop records in Actividad. Switch off (production) — the
// save is exactly what it always was.
import type { QueryClient } from '@tanstack/react-query'
import { useListingFormStore, type ListingFormData } from '@/stores/listingFormStore'
import { firestoreService } from '@/services/firestoreService'
import { storageService } from '@/services/storageService'
import { sendPhotoMasters } from '@/services/photoMasterService'
import { invalidateListingQueries } from '@/lib/listingQueries'
import { isSwitchOn, readCapabilitySwitches } from '@/lib/capabilitySwitches'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import type { User } from '@/types/user'
import type { Currency } from '@/types/enums'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { normalizedAddressOnEdit, publicLocationOnEdit } from './editLocation'
import { coverMicroThumbOnEdit } from './editMedia'
import {
  COMMAND_GATEWAY_SWITCH,
  EDIT_SAVE_FAILED,
  EDIT_PARTLY_SAVED,
  descriptionToSend,
  expectedFromListing,
  directListingFields,
  sendDescriptionFirst,
} from './editListingSave'
import { updateListingDescription } from './services/listingUpdateService'
import { editCompanyListing } from './services/companyEditService'

/** What makes two description requests "the same request" (one gateway key). */
function descriptionRequest(listingId: string, send: string, expected: { version: number; description: string }): string {
  return JSON.stringify([listingId, send, expected.version, expected.description])
}

/**
 * The gateway request key of an edit's description. Kept by the screen while
 * the same request may be sent again (a lost answer), so the server never
 * applies it twice; a different request gets a new key.
 */
export type DescriptionKeyRef = { current: { key: string; request: string } | null }

export type EditSaveResult =
  | { kind: 'saved' }
  /** "Alguien cambió esto mientras lo editabas. Vuelve a abrirlo." — the screen reloads the listing. */
  | { kind: 'stale'; message: string }
  | { kind: 'failed'; message: string }

export async function saveListingEdit({
  user, data, price, listingId, propertyId, descriptionKey, onProgress, queryClient,
}: {
  user: User
  data: ListingFormData
  price: { amount: number; currency: Currency }
  listingId: string
  propertyId: string
  descriptionKey: DescriptionKeyRef
  /** "Subiendo fotos...", "Actualizando propiedad..." */
  onProgress: (line: string) => void
  queryClient: QueryClient
}): Promise<EditSaveResult> {
  // Set once the gateway saved the description: a later failure must say so.
  let descriptionSaved = false
  try {
    const expected = useListingFormStore.getState().editExpected
    // A company listing takes no direct write at all: the whole edit is ONE
    // gateway request, sent after the photos are up (FIX-COMPANY-EDIT).
    const companyInmId = expected?.inmId
    const gatewayOn = !companyInmId && isSwitchOn(await readCapabilitySwitches(), COMMAND_GATEWAY_SWITCH)
    const send = descriptionToSend(data.description, expected, gatewayOn)
    let idempotencyKey: string | undefined
    if (send !== null && expected) {
      const request = descriptionRequest(listingId, send, expected)
      if (descriptionKey.current?.request !== request) descriptionKey.current = { key: newIdempotencyKey(), request }
      idempotencyKey = descriptionKey.current.key
      onProgress('Guardando descripción...')
    }
    const first = await sendDescriptionFirst({
      send,
      gatewayOn,
      expected,
      idempotencyKey,
      call: (req) => updateListingDescription({ listingId, uid: user.id, ...req }),
      refresh: async () => {
        const fresh = await firestoreService.getListingWithProperty(listingId)
        return fresh ? expectedFromListing(fresh.listing, fresh.property) : null
      },
      newKey: newIdempotencyKey,
    })
    if (first.kind === 'refused') {
      // A lost answer keeps its key: GUARDAR again is the same request —
      // the resend's own, with the fresh version, when it was the resend.
      if (first.code === 'error' && first.sent && send !== null) {
        useListingFormStore.getState().setEditExpected(first.sent.expected)
        descriptionKey.current = { key: first.sent.key, request: descriptionRequest(listingId, send, first.sent.expected) }
      } else {
        descriptionKey.current = null
      }
      if (first.code === 'stale') return { kind: 'stale', message: first.message }
      return { kind: 'failed', message: first.message || EDIT_SAVE_FAILED }
    }
    if (first.applied) {
      descriptionKey.current = null
      // A retry after a later step fails compares against what the server now holds.
      useListingFormStore.getState().setEditExpected({
        ...first.applied.expected,
        version: first.applied.version,
        description: first.applied.description,
      })
      descriptionSaved = true
    }

    // Upload new photos if any
    let newPhotoKeys: string[] = []
    let newBlurHashes: string[] = []
    let newMicroThumbs: string[] = []
    if (data.photos.length > 0) {
      onProgress('Subiendo fotos...')
      const results = await storageService.uploadMultiplePropertyPhotos(propertyId, data.photos)
      newPhotoKeys = results.map(r => r.objectKey)
      newBlurHashes = results.map(r => r.blurHash)
      newMicroThumbs = results.map(r => r.microThumb)
    }

    // Once saved, in the background: the larger private copies of the new photos (ADR-115).
    const sendCopies = () => sendPhotoMasters(newPhotoKeys.map((objectKey, i) => ({ file: data.photos[i]!, objectKey })))

    // Ordered photo keys and blurHashes from photoOrder, aligned position for
    // position so the cover photo's hash is at index 0, etc.
    let allPhotoKeys: string[]
    let allBlurHashes: string[]
    if (data.photoOrder.length > 0) {
      allPhotoKeys = data.photoOrder.map(entry =>
        entry.type === 'existing' ? data.existingPhotoUrls[entry.index]! : newPhotoKeys[entry.index]!,
      )
      allBlurHashes = data.photoOrder.map(entry =>
        entry.type === 'existing' ? data.existingPhotoBlurHashes[entry.index] ?? '' : newBlurHashes[entry.index] ?? '',
      )
    } else {
      // Listings edited before photo ordering was added
      allPhotoKeys = [...data.existingPhotoUrls, ...newPhotoKeys]
      allBlurHashes = [...data.existingPhotoBlurHashes, ...newBlurHashes]
    }

    // Photos the person removed: deleted from R2 after the Firestore writes succeed.
    const keptKeys = new Set(data.existingPhotoUrls)
    const removedKeys = data.originalExistingPhotoUrls.filter((k) => !keptKeys.has(k))

    // The cover's blurred preview: rewriting `media` without it dropped it.
    const coverMicroThumb = coverMicroThumbOnEdit({
      photoOrder: data.photoOrder,
      existingPhotoUrls: data.existingPhotoUrls,
      newMicroThumbs,
      originalCoverKey: data.originalExistingPhotoUrls[0],
      originalCoverMicroThumb: data.originalCoverMicroThumb ?? '',
    })
    const editedMedia = {
      propertyPhotoUrls: allPhotoKeys,
      photoKeys: allPhotoKeys,
      photoBlurHashes: allBlurHashes,
      ...(coverMicroThumb ? { primaryPhotoMicroThumb: coverMicroThumb } : {}),
    }

    onProgress('Actualizando propiedad...')
    const publicLocation = publicLocationOnEdit(data)
    const propertyFields = {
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
        ...publicLocation,
        urbanizacion: data.urbanizacion,
        distrito: data.distrito,
        provincia: data.provincia,
        departamento: data.departamento,
        countryIsoCode: 'PE',
      },
      currentPrice: { amount: price.amount, currency: price.currency },
      // The address text went stale after an address change: an edit never rewrote it.
      normalizedAddress: normalizedAddressOnEdit(publicLocation.calle, data),
    }

    if (companyInmId && expected) {
      const gatewayMedia = {
        photoKeys: allPhotoKeys,
        photoBlurHashes: allBlurHashes,
        ...(coverMicroThumb ? { primaryPhotoMicroThumb: coverMicroThumb } : {}),
      }
      const listingFields = {
        description: data.description,
        price: { amount: price.amount, currency: price.currency },
        showExactLocation: data.showExactLocation,
        media: gatewayMedia,
      }
      // JSON drops the `undefined` parts (an empty bedroom count), as the direct write did.
      const property = JSON.parse(JSON.stringify({ ...propertyFields, media: gatewayMedia })) as Record<string, unknown>
      // One request, one key: a lost answer sent again is the same request.
      const request = JSON.stringify([listingId, expected.version, listingFields, property])
      if (descriptionKey.current?.request !== request) descriptionKey.current = { key: newIdempotencyKey(), request }
      onProgress('Guardando cambios...')
      const answer = await editCompanyListing({
        listingId,
        inmId: companyInmId,
        listing: listingFields,
        property,
        expectedVersion: expected.version,
        idempotencyKey: descriptionKey.current.key,
      })
      if (!answer.ok) {
        // A lost answer keeps its key; any other answer is final.
        if (answer.code !== 'error') descriptionKey.current = null
        await invalidateListingQueries(queryClient, listingId)
        if (answer.code === 'stale') return { kind: 'stale', message: answer.message }
        return { kind: 'failed', message: answer.message || EDIT_SAVE_FAILED }
      }
      descriptionKey.current = null
      useListingFormStore.getState().setEditExpected({ ...expected, version: answer.version, description: data.description.trim() })
      if (removedKeys.length > 0) {
        try {
          await storageService.deleteR2Photos(removedKeys)
        } catch (cleanupErr) {
          console.warn('R2 cleanup failed for removed photos:', cleanupErr)
        }
      }
      sendCopies()
      await invalidateListingQueries(queryClient, listingId)
      return { kind: 'saved' }
    }

    await firestoreService.updateProperty(propertyId, { ...propertyFields, media: editedMedia })

    await firestoreService.updateListing(listingId, directListingFields({
      // operationType is denormalized from Property → Listing so Firestore
      // can filter without joining; re-written on edit or the listing's tab
      // goes stale (oqupa/docs/diagnostics/listing-denormalization-divergence.md).
      operationType: data.operationType as Listing['operationType'],
      description: data.description,
      price: { amount: price.amount, currency: price.currency },
      role: data.role as Listing['role'],
      // Agent help is not written: the Mis Propiedades card owns it
      // (ADR-043 D10; hostile review #4).
      media: editedMedia,
      contactInfo: user.contactInfo,
      showExactLocation: data.showExactLocation,
    }, { gatewayUsed: first.gatewayUsed, expected: useListingFormStore.getState().editExpected }))

    sendCopies()

    // Best-effort R2 cleanup; orphans can be reaped later.
    if (removedKeys.length > 0) {
      try {
        await storageService.deleteR2Photos(removedKeys)
      } catch (cleanupErr) {
        console.warn('R2 cleanup failed for removed photos:', cleanupErr)
      }
    }

    await invalidateListingQueries(queryClient, listingId)
    return { kind: 'saved' }
  } catch (err) {
    console.error('Submission error:', err)
    // Read again even on error, so Mis propiedades reflects any partial change.
    await invalidateListingQueries(queryClient, listingId)
    const message = err instanceof Error ? err.message : ''
    let shown: string
    if (message.includes('permission-denied') || message.includes('PERMISSION_DENIED')) {
      shown = 'No tienes permisos para realizar esta acción.'
    } else if (message.includes('not-found')) {
      shown = 'No se encontró la publicación. Puede haber sido eliminada.'
    } else if (/storage|upload/i.test(message)) {
      shown = 'Error al subir las fotos. Verifica tu conexión e intenta de nuevo.'
    } else if (!navigator.onLine) {
      shown = 'Sin conexión a internet. Verifica tu conexión e intenta de nuevo.'
    } else {
      shown = 'Error al guardar. Intenta de nuevo.'
    }
    // The description already went through the gateway: say so first.
    return { kind: 'failed', message: descriptionSaved ? `${EDIT_PARTLY_SAVED} ${shown}` : shown }
  }
}
