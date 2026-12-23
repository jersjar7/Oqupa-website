// PUB-41 (E21 w-stillreserved) — «¿Sigue reservado?» above Mis propiedades: the 14-day question about the confirmed
// owner's Reservada of the whole house. SIGUE RESERVADO re-confirms it, YA ESTÁ DISPONIBLE ends it, YA SE ALQUILÓ /
// YA SE VENDIÓ closes her offer (the owner's word closes the whole house on the server). Unanswered twice, the
// server ends the reservation by itself.
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/app/components/ui/Toast'
import { statusDoneMessage } from '@/app/components/ui/StatusChip'
import { useAuthStore } from '@/stores/authStore'
import { invalidateListingQueries } from '@/lib/listingQueries'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import { newIdempotencyKey, runStatusSteps } from '@/app/features/listings/myListings/listingStatusService'
import { genderOf, stepsFor } from '@/app/features/listings/myListings/ownerTable'
import { confirmedLine } from '@/app/features/listings/myListings/sharedLines'
import { StillReservedCard } from './OwnerRowParts'
import { callOwnerHouse, type OwnerHouseAnswer } from './ownerHouseService'
import { OWNER_HOUSE_KEY } from './useOwnerHouseStates'
import { stillReservedBody, stillReservedSummary } from './ownerWords'

type Item = { listing: Listing; property: Property }

export default function StillReservedBlock({ items, states, describe }: {
  items: Item[]
  states: Map<string, OwnerHouseAnswer>
  /** The row's own price text and first photo (the table owns those rules). */
  describe: (item: Item) => { photo: string | null; price: string }
}) {
  const uid = useAuthStore().user?.id
  const toast = useToast()
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<Set<string>>(() => new Set())
  const it = items.find((i) => states.get(i.listing.id)?.reserved?.askDue === true && !done.has(i.listing.id))
  if (!it || !uid) return null
  const { listing, property } = it
  const gender = genderOf(property.propertyType)
  const word = (PROPERTY_TYPE_LABELS[property.propertyType] ?? 'propiedad').toLowerCase()
  const rental = property.operationType === 'alquiler'
  const since = states.get(listing.id)?.reserved?.at ?? null
  const { photo, price } = describe(it)

  const settle = async (run: () => Promise<{ ok: boolean; message?: string }>, message: string) => {
    if (saving) return
    setSaving(true)
    const out = await run()
    setSaving(false)
    void queryClient.invalidateQueries({ queryKey: [OWNER_HOUSE_KEY] })
    void invalidateListingQueries(queryClient, listing.id)
    if (out.ok) {
      setDone((d) => new Set(d).add(listing.id))
      toast.show({ kind: 'done', message })
    } else {
      toast.show({ kind: 'error', message: out.message ?? 'No pudimos completar el pedido. Intenta de nuevo.' })
    }
  }
  const closeIt = () => settle(async () => {
    const steps = stepsFor({ status: listing.status, availability: listing.availability }, rental ? 'rented' : 'sold')
    const r = await runStatusSteps({ listingId: listing.id, uid, version: listing.version ?? 0, steps, keys: steps.map(() => newIdempotencyKey()) })
    return r.ok ? { ok: true } : { ok: false, message: r.message }
  }, statusDoneMessage(rental ? 'rented' : 'sold', gender))

  return (
    <StillReservedCard
      photo={photo}
      summary={stillReservedSummary({ propertyWord: word, place: property.location.distrito ?? '', price, since, gender })}
      body={stillReservedBody(word, gender)}
      rental={rental}
      saving={saving}
      onAvailable={() => void settle(async () => { const r = await callOwnerHouse('release', listing.id); return r.ok ? { ok: true } : r }, statusDoneMessage('available', gender))}
      onClosed={() => void closeIt()}
      onStill={() => void settle(async () => { const r = await callOwnerHouse('reserve', listing.id); return r.ok ? { ok: true } : r }, confirmedLine(new Date(), gender) ?? '')}
    />
  )
}
