// PUB-16 — "Asesores interesados" (concept w-interested, w-chosen; the app's
// PUB-15 screen, listing_claimed_realtors_page.dart). Reached from Mis
// propiedades: the banner's VER ASESORES / CAMBIAR and the card's ⋯ entry.
//
// The asesores who offered help, side by side. With the `commandGateway`
// switch on, ELEGIR A MIGUEL runs representation.choose — his offer is his yes,
// so he is her asesor at once — and once chosen his card comes first with
// DEJAR DE TRABAJAR CON MIGUEL (representation.stop) and the others read
// CAMBIAR A …. Off (production today): today's invitation, said as one, one at a
// time, and today's removal. "Ninguno por ahora" only closes the Mis
// propiedades banner (no write, nobody told).
import { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ShieldCheck, Users } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useListingDetails } from '@/hooks/useListings'
import { useListingClaims } from '@/hooks/useRealtorLeads'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { COMMAND_GATEWAY_SWITCH } from '@/app/features/listings/editListingSave'
import Button from '@/app/components/ui/Button'
import Spinner from '@/app/components/ui/Spinner'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { RealtorClaim } from '@/types/realtorClaim'
import {
  ASESOR_COPY, cardMode, dismissKey, firstName, homeWord, orderClaims, type AsesorNotice,
} from '@/app/features/asesores/lib/asesorChoice'
import { writeNinguno } from '@/app/features/asesores/lib/ninguno'
import InterestedAsesorCard from '@/app/features/asesores/components/InterestedAsesorCard'
import ChooseAsesorDialog from '@/app/features/asesores/components/ChooseAsesorDialog'
import StopAsesorDialog from '@/app/features/asesores/components/StopAsesorDialog'

export default function InterestedAgentsPage() {
  const { id: listingId } = useParams<{ id: string }>()
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()
  const gatewayOn = useCapabilitySwitch(COMMAND_GATEWAY_SWITCH)
  const [choosing, setChoosing] = useState<{ claim: RealtorClaim; currentFirst: string | null; gatewayOn: boolean } | null>(null)
  const [stopping, setStopping] = useState<{ claim: RealtorClaim; pending: boolean; gatewayOn: boolean } | null>(null)

  const listingDetails = useListingDetails(listingId)
  const listing = listingDetails.data?.listing
  const property = listingDetails.data?.property
  const claims = useListingClaims(listing?.ownerId === user?.id ? user?.id : undefined, listingId)

  if (listingDetails.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center py-12">
        <Spinner size="lg" />
      </div>
    )
  }

  // Not found or not hers: say so rather than bouncing silently (audit 2026-11-02).
  if (!listing || !property || listing.ownerId !== user?.id || !listingId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-serif text-[28px] font-normal text-text-primary">Esta publicación ya no existe.</h1>
        <p className="mt-2 text-text-secondary">Puede que la hayas eliminado o que el enlace esté incompleto.</p>
        <div className="mt-6 flex justify-center">
          <Button onClick={() => navigate('/app/listings')}>Volver</Button>
        </div>
      </div>
    )
  }

  const back = (state?: AsesorNotice) => navigate('/app/listings', state ? { state } : undefined)
  const all = (claims.data ?? []) as RealtorClaim[]
  const { active, declined } = orderClaims(all, listing)
  const current = listing.assignedRealtorId ?? null
  const accepted = !!current && listing.assignmentStatus === 'accepted'
  const currentClaim = all.find((c) => c.realtorId === current)
  const currentFirst = currentClaim ? firstName(currentClaim.realtorName) : 'Tu asesor'
  const kind = `${PROPERTY_TYPE_LABELS[property.propertyType]} en ${property.location.distrito}`
  const home = homeWord(property.propertyType, property.location.distrito)

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <Link
        to="/app/listings"
        className="inline-flex min-h-11 items-center gap-2 font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover"
      >
        <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
        Mis propiedades
      </Link>

      <div className="mt-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-serif text-[28px] font-normal leading-9 text-ink sm:text-[34px] sm:leading-10">{ASESOR_COPY.title}</h1>
          <p className="mt-1 text-base text-ink-secondary">
            {accepted ? kind : `${kind} · ${ASESOR_COPY.youChoose}`}
          </p>
        </div>
        {/* Until she has chosen: closes the banner on Mis propiedades, nothing more. */}
        {!current && active.length > 0 && (
          <button
            type="button"
            onClick={() => { writeNinguno(listingId, dismissKey(active)); back() }}
            className="inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded"
          >
            {ASESOR_COPY.noneForNow}
          </button>
        )}
      </div>
      <Link
        to="/app/buenas-practicas"
        className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-secondary hover:text-secondary-hover"
      >
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        Buenas prácticas
      </Link>

      <div className="mt-4">
        {claims.isLoading && (
          <div className="flex justify-center py-8"><Spinner size="lg" /></div>
        )}

        {claims.isError && (
          <div className="rounded-2xl bg-white p-10 text-center shadow-light">
            <p className="text-error-strong">{ASESOR_COPY.loadFailed}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => claims.refetch()}>Reintentar</Button>
          </div>
        )}

        {claims.data && all.length === 0 && (
          <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
            <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-green-soft">
              <Users className="h-[34px] w-[34px] text-secondary" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-sans text-[22px] font-medium text-ink">{ASESOR_COPY.emptyTitle}</h2>
            <p className="mt-2 text-[15px] text-ink-secondary">{ASESOR_COPY.emptyBody}</p>
          </div>
        )}

        {active.length > 0 && (
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {active.map((claim) => {
              const mode = cardMode(claim, listing, gatewayOn)
              const canChoose = mode === 'choose' || mode === 'switch' || mode === 'invite' || mode === 'pending-choose'
              return (
                <InterestedAsesorCard
                  key={claim.id}
                  claim={claim}
                  mode={mode}
                  onChoose={canChoose ? () => setChoosing({ claim, currentFirst: mode === 'switch' ? currentFirst : null, gatewayOn }) : undefined}
                  onStop={mode === 'chosen' || mode === 'pending' || mode === 'pending-choose'
                    ? () => setStopping({ claim, pending: mode !== 'chosen', gatewayOn })
                    : undefined}
                />
              )
            })}
          </div>
        )}

        {declined.length > 0 && (
          <section data-testid="asesores-declined" className="mt-8">
            <p className="font-sans text-sm font-medium uppercase tracking-wide text-ink-tertiary">{ASESOR_COPY.declinedSection}</p>
            <div className="mt-3 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {declined.map((claim) => (
                <InterestedAsesorCard key={claim.id} claim={claim} mode="none" declined />
              ))}
            </div>
          </section>
        )}
      </div>

      {choosing && (
        <ChooseAsesorDialog
          listingId={listingId}
          claim={choosing.claim}
          gatewayOn={choosing.gatewayOn}
          currentFirst={choosing.currentFirst}
          onClose={() => setChoosing(null)}
          onDone={(outcome, first) => { setChoosing(null); back({ asesorNotice: outcome, first }) }}
        />
      )}
      {stopping && (
        <StopAsesorDialog
          listingId={listingId}
          asesorUid={stopping.claim.realtorId}
          asesorName={stopping.claim.realtorName}
          home={home}
          pending={stopping.pending}
          gatewayOn={stopping.gatewayOn}
          onClose={() => setStopping(null)}
          onDone={(outcome) => { setStopping(null); back({ asesorNotice: outcome }) }}
        />
      )}
    </div>
  )
}
