// PUB-16 — the lines at the top of Mis propiedades (concept w-misprops /
// w-mispropschosen), one per listing that needs one:
// - offers waiting, nobody chosen: "3 asesores quieren ayudarte a vender tu
//   casa en Castilla · Miguel, Rosa y Jorge. Tú eliges a uno, o a ninguno."
//   and VER ASESORES. "Ninguno por ahora" on that screen closes it until
//   someone new offers;
// - an asesor accepted: "Trabajas con Miguel Castro en tu casa en Castilla ·
//   Miguel recibe los mensajes de compradores.", CAMBIAR (the screen, his card
//   first) and "Dejar de trabajar con Miguel";
// - an older app's invitation still pending: "Invitaste a …", buyers still
//   reach her, CAMBIAR and "Cancelar invitación".
// The concept writes "Dejar de trabajar con él"; the asesor's gender is not
// known, so his first name is used, as the app does.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import {
  ASESOR_COPY, asesorBanner, firstName, homeWord, isDismissed, type ClaimLike,
} from '../lib/asesorChoice'
import { readNinguno } from '../lib/ninguno'
import AsesorMonogram from './AsesorMonogram'
import StopAsesorDialog from './StopAsesorDialog'

export interface BannerEntry {
  listing: Listing
  property: Property
  /** Her listing's offers; undefined while loading (nothing is shown yet). */
  claims: ClaimLike[] | undefined
}

interface Props {
  entries: BannerEntry[]
  gatewayOn: boolean
  /** After a stop from here: Mis propiedades says so. */
  onNotice: (outcome: 'stopped' | 'cancelled') => void
}

const BUTTON_BASE =
  'inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-5 font-sans text-sm font-bold uppercase tracking-[1px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'
const OUTLINE = `${BUTTON_BASE} bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft2`
const MAIN = `${BUTTON_BASE} bg-secondary text-white hover:bg-green-d`

export default function AsesorBanners({ entries, gatewayOn, onNotice }: Props) {
  const [stopping, setStopping] = useState<{ entry: BannerEntry; asesorUid: string; name: string; pending: boolean } | null>(null)

  const banners = entries.flatMap((entry) => {
    if (!entry.claims) return []
    const { listing, property } = entry
    const b = asesorBanner(listing, entry.claims, {
      propertyType: property.propertyType,
      distrito: property.location.distrito,
      isRental: property.operationType === 'alquiler',
    })
    if (!b) return []
    if (b.kind === 'interested' && isDismissed(readNinguno(listing.id), b.offers)) return []
    return [{ entry, b }]
  })
  if (banners.length === 0) return null

  return (
    <div className="mt-6 flex flex-col gap-3">
      {banners.map(({ entry, b }) => {
        const id = entry.listing.id
        const agents = `/app/listings/${id}/agents`
        return (
          <section
            key={id}
            aria-label={b.title}
            data-testid={`asesor-banner-${b.kind}`}
            className="flex flex-col gap-3 rounded-[18px] bg-green-soft px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:gap-4"
          >
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-3.5">
              {b.kind === 'interested' ? (
                <span className="flex shrink-0 gap-1">
                  {b.offers.slice(0, 3).map((c) => (
                    <span key={c.realtorId} className="inline-flex">
                      <AsesorMonogram name={c.realtorName} size={36} />
                    </span>
                  ))}
                </span>
              ) : (
                <AsesorMonogram name={b.asesor?.realtorName ?? ''} size={40} />
              )}
              <div className="min-w-0">
                <p className="font-sans text-base font-medium leading-snug text-ink">{b.title}</p>
                <p className="mt-0.5 text-sm leading-5 text-ink">{b.line}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 lg:shrink-0 lg:flex-nowrap">
              {b.kind === 'interested' ? (
                <Link to={agents} className={MAIN}>{ASESOR_COPY.seeAsesores}</Link>
              ) : (
                <>
                  <Link to={agents} className={OUTLINE}>{ASESOR_COPY.change}</Link>
                  <button
                    type="button"
                    onClick={() => setStopping({
                      entry,
                      asesorUid: entry.listing.assignedRealtorId!,
                      name: b.asesor?.realtorName ?? '',
                      pending: b.kind === 'pending',
                    })}
                    className="min-h-11 whitespace-nowrap rounded font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:text-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  >
                    {b.kind === 'pending'
                      ? ASESOR_COPY.cancelInvitation
                      : ASESOR_COPY.stopButton(b.asesor ? firstName(b.asesor.realtorName) : 'tu asesor')}
                  </button>
                </>
              )}
            </div>
          </section>
        )
      })}
      {stopping && (
        <StopAsesorDialog
          listingId={stopping.entry.listing.id}
          asesorUid={stopping.asesorUid}
          asesorName={stopping.name}
          home={homeWord(stopping.entry.property.propertyType, stopping.entry.property.location.distrito)}
          pending={stopping.pending}
          gatewayOn={gatewayOn}
          onClose={() => setStopping(null)}
          onDone={(outcome) => { setStopping(null); onNotice(outcome) }}
        />
      )}
    </div>
  )
}

