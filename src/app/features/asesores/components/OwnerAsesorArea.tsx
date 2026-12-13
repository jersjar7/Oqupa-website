// PUB-16 — Mis propiedades' asesor part: reads the owner's offers once (only
// mounted when a listing needs them), draws the banners and hands each card
// the name of the asesor she works with.
import type { ReactNode } from 'react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { COMMAND_GATEWAY_SWITCH } from '@/app/features/listings/editListingSave'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import type { RealtorClaim } from '@/types/realtorClaim'
import { useOwnerAsesorClaims } from '../hooks/useOwnerAsesorClaims'
import { fullName } from '../lib/asesorChoice'
import AsesorBanners from './AsesorBanners'

interface Props {
  ownerId: string | undefined
  items: { listing: Listing; property: Property }[]
  onNotice: (outcome: 'stopped' | 'cancelled') => void
  /** The cards, given each listing's chosen asesor's full name. */
  children: (asesorNameOf: (listing: Listing) => string | undefined) => ReactNode
}

export default function OwnerAsesorArea({ ownerId, items, onNotice, children }: Props) {
  const gatewayOn = useCapabilitySwitch(COMMAND_GATEWAY_SWITCH)
  const byListing = useOwnerAsesorClaims(ownerId, items.map((i) => i.listing))
  const nameOf = (listing: Listing) => {
    const c: RealtorClaim | undefined = byListing?.[listing.id]?.find((x) => x.realtorId === listing.assignedRealtorId)
    return c && c.realtorName.trim() ? fullName(c.realtorName) : undefined
  }
  return (
    <>
      <AsesorBanners
        gatewayOn={gatewayOn}
        onNotice={onNotice}
        entries={items.map(({ listing, property }) => ({ listing, property, claims: byListing ? (byListing[listing.id] ?? []) : undefined }))}
      />
      {children(nameOf)}
    </>
  )
}
