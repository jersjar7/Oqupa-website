// NEG-34 (w-leads): one owner asking for an asesor — photo, what they want,
// price, where, and how many asesores already offered (three bars).
import { card as cardUrl } from '@/lib/imageUrl'
import { getPriceSuffix } from '@/lib/formatters'
import { PROPERTY_TYPE_LABELS, CURRENCY_SYMBOLS } from '@/types/enums'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import { ofrecieronText, sinceText } from '../lib/leadsAllowance'

export function priceOf(listing: Listing, property: Property): string {
  const symbol = CURRENCY_SYMBOLS[listing.price.currency as keyof typeof CURRENCY_SYMBOLS] ?? listing.price.currency
  const suffix = getPriceSuffix(property.operationType, property.rentalDurationType)
  return `${symbol} ${listing.price.amount.toLocaleString('es-PE')}${suffix ? ` ${suffix}` : ''}`
}

export function wantsOf(property: Property): string {
  return property.operationType === 'venta' ? 'Quiere vender' : 'Pone en alquiler'
}

interface Props {
  listing: Listing
  property: Property
  selected: boolean
  /** The offer went out: «Esperando al dueño». */
  sent?: boolean
  onSelect: () => void
}

export default function OfferLeadCard({ listing, property, selected, sent, onSelect }: Props) {
  const photoRefs = property.media.photoKeys ?? property.media.propertyPhotoUrls ?? []
  const photo = photoRefs[0] ? cardUrl(photoRefs[0]) : null
  const offered = sent ? Math.min(listing.maxRealtors, listing.currentClaimsCount + 1) : listing.currentClaimsCount
  const zone = [property.location?.distrito, property.location?.provincia].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ')
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      data-testid="offer-card"
      className={[
        'flex w-full gap-3.5 rounded-2xl border bg-white p-3.5 text-left transition-shadow hover:shadow-medium',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/40',
        selected ? 'border-secondary ring-2 ring-secondary' : 'border-border',
      ].join(' ')}
    >
      <span
        className="h-20 w-24 shrink-0 rounded-xl bg-surface-muted bg-cover bg-center"
        style={photo ? { backgroundImage: `url(${photo})` } : undefined}
        aria-hidden="true"
      />
      <span className="min-w-0 grow">
        <span className="flex items-center justify-between gap-2">
          <span className="font-sans text-[13px] font-medium uppercase text-text-primary">{wantsOf(property)}</span>
          <span className="shrink-0 text-[13px] text-text-secondary">{sinceText(listing.publishedAt ?? listing.createdAt)}</span>
        </span>
        <span className="block font-sans text-[17px] font-bold text-text-primary">{priceOf(listing, property)}</span>
        <span className="block truncate text-sm text-text-primary">
          {PROPERTY_TYPE_LABELS[property.propertyType]}{zone ? ` · ${zone}` : ''}
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: Math.min(listing.maxRealtors, 5) }, (_, i) => i).map((i) => (
              <span key={i} className={`h-[7px] w-[18px] rounded ${i < offered ? 'bg-secondary' : 'bg-border'}`} />
            ))}
          </span>
          <span className="text-sm text-text-secondary">
            {sent ? 'Esperando al dueño' : ofrecieronText(listing.currentClaimsCount, listing.maxRealtors)}
          </span>
        </span>
      </span>
    </button>
  )
}
