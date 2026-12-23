// NEG-34 (w-leads, w-leadsent): the offer, on the right of the list — the
// owner's request, then «Ofrecer ayuda»; once sent, «Enviado».
// The message and «Quién la atiende» of the drawing are not here: claimOpportunity
// takes no message and no handler yet (see the verification doc) — the asesor
// who offers is the one who gets the WhatsApp.
import { Send } from 'lucide-react'
import { bathroomsLabel, bedroomsLabel } from '@/lib/roomCounts'
import { fullSize as fullSizeUrl } from '@/lib/imageUrl'
import { Button } from '@/app/components/ui'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import { atLimitSentence, ofrecieronText, offerLine, sinceText, type Allowance } from '../lib/leadsAllowance'
import { priceOf } from './OfferLeadCard'
import NeedMoreLink from './NeedMoreLink'

interface Props {
  listing: Listing
  property: Property
  allowance: Allowance
  pending: boolean
  onOffer: () => void
}

export default function OfferPanel({ listing, property, allowance, pending, onOffer }: Props) {
  const photoRefs = property.media.photoKeys ?? property.media.propertyPhotoUrls ?? []
  const photo = photoRefs[0] ? fullSizeUrl(photoRefs[0]) : null
  const slotsFull = listing.currentClaimsCount >= listing.maxRealtors
  const blocked = allowance.atLimit
  const bed = property.specs?.bedroomCount != null
    ? bedroomsLabel(property.specs.bedroomCount, { propertyType: property.propertyType }) : null
  const bath = bathroomsLabel(property.specs?.bathroomCount)
  const area = property.specs?.totalAreaInSquareMeters ? `${property.specs.totalAreaInSquareMeters} m²` : null
  const specs = [bed, bath, area].filter(Boolean).join(' · ')
  return (
    <section className="rounded-2xl border border-border bg-white p-5 sm:p-6" aria-label="Ofrecer ayuda" data-testid="offer-panel">
      <div className="flex gap-3.5">
        <div
          className="h-[90px] w-[120px] shrink-0 rounded-[14px] bg-surface-muted bg-cover bg-center"
          style={photo ? { backgroundImage: `url(${photo})` } : undefined}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h2 className="font-serif text-[22px] font-normal leading-tight text-text-primary">
            {PROPERTY_TYPE_LABELS[property.propertyType]} en {property.location?.distrito} ·{' '}
            <span className="whitespace-nowrap text-secondary">{priceOf(listing, property)}</span>
          </h2>
          {specs && <p className="mt-1 text-sm text-text-secondary">{specs}</p>}
          <p className="text-sm text-text-secondary">Pidió ayuda {sinceText(listing.publishedAt ?? listing.createdAt)}</p>
          <p className="text-sm text-text-secondary">{ofrecieronText(listing.currentClaimsCount, listing.maxRealtors)}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[26rem] text-sm text-text-secondary" data-testid="offer-line">
          {slotsFull ? 'Ya no hay cupos.' : blocked ? atLimitSentence(allowance) : offerLine(allowance)}
        </p>
        <Button variant="main" onClick={onOffer} disabled={blocked || slotsFull || pending} isLoading={pending}>
          <Send className="h-[17px] w-[17px]" aria-hidden="true" /> Ofrecer ayuda
        </Button>
      </div>
      {blocked && allowance.needMore && <NeedMoreLink className="mt-1" />}
    </section>
  )
}

/** w-leadsent: the offer went out. */
export function OfferSent({ onNext, hasNext }: { onNext: () => void; hasNext: boolean }) {
  return (
    <section className="flex flex-col items-center rounded-2xl border border-border bg-white px-7 py-10 text-center" data-testid="offer-sent">
      <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-secondary" aria-hidden="true">
        <Send className="h-[34px] w-[34px] text-white" />
      </span>
      <h2 className="mt-4 font-serif text-[22px] font-normal text-text-primary">Enviado</h2>
      <p className="mt-1 text-text-secondary">Si te elige, recibes su WhatsApp.</p>
      {hasNext && (
        <Button variant="outline" className="mt-4 px-6 h-[46px]" onClick={onNext}>Ver la siguiente</Button>
      )}
    </section>
  )
}
