import { useEffect, useState } from 'react'
import { Building2, Heart, House, ImageOff, Users } from 'lucide-react'
import Avatar from './Avatar'
import DestacadoBadge from './DestacadoBadge'
import { FOCUS_RING, type DemoState } from './states'
import ProgressivePhoto from '@/app/components/shell/ProgressivePhoto'

export interface ListingTileData {
  href: string
  photoUrl?: string
  /** VAR-01: the R2 key of the photo, so it can load blurred on a slow network. */
  photoRef?: string
  /** VAR-01: the listing's stored preview (data URL), shown blurred until the photo is in. */
  placeholderUrl?: string
  /** Already formatted: "US$ 96,000", "S/ 1,800 al mes". */
  price: string
  /** Absent while not chosen yet (the Publicar preview). */
  operation?: 'venta' | 'alquiler'
  /** The type word the person sees: Casa, Departamento, Terreno, … */
  typeLabel: string
  bedrooms?: number
  /** PUB-08: shown when given ("1 baño"). */
  bathrooms?: number
  areaM2?: number
  address: string
  destacado?: boolean
  /** DISC-37: «Lo ofrecen N» on the photo — a shared house (concept wcard). */
  offeredBy?: number
}

/** "Casa · 3 hab. · 160 m²". Bedrooms show exactly what was entered, 0 included (ADR-053). */
export function listingFacts(l: Pick<ListingTileData, 'typeLabel' | 'bedrooms' | 'areaM2'> & { bathrooms?: number }): string {
  const f = [l.typeLabel]
  if (typeof l.bedrooms === 'number') f.push(`${l.bedrooms} hab.`)
  if (typeof l.bathrooms === 'number') f.push(l.bathrooms === 1 ? '1 baño' : `${l.bathrooms} baños`)
  if (l.areaM2) f.push(`${l.areaM2.toLocaleString('en-US')} m²`)
  return f.join(' · ')
}

/** m-w-guardados: «US$ 182,000» is «US$ 182k», «S/ 2,200 al mes» is «S/ 2,200/mes» (the drawn small card). */
export function compactPrice(price: string): string {
  return price
    .replace(/(\d{1,3}(?:,\d{3})+)/g, (m) => { const n = Number(m.replace(/,/g, '')); return n >= 10_000 && n % 1000 === 0 ? `${n / 1000}k` : m })
    .replace(/ al mes$/, '/mes')
}

/** m-w-guardados, the small card: «Casa · Los Ejidos» (the type and the first place of the address). */
export function compactTileLine(typeLabel: string, address: string): string {
  const place = address.split(',')[0]?.trim() ?? ''
  const type = typeLabel === 'Departamento' ? 'Depto.' : typeLabel
  return place ? `${type} · ${place}` : type
}

interface ListingTileProps {
  listing: ListingTileData
  /** Without it there is no heart. Called with the new saved value. */
  onToggleSave?: (saved: boolean) => void
  saved?: boolean
  /** A closed listing (only in Guardados): the word on its badge, e.g. "Vendida". */
  closedLabel?: string
  /** Hover in and out — the map darkens this listing's pin and brings it to the front. */
  onHoverChange?: (hovered: boolean) => void
  /** /components page only: hover is drawn on the card, focus on its link. */
  demo?: Extract<DemoState, 'hover' | 'focus'>
  className?: string
  /** VAR-02: a taller photo on the phone's list (m-w-list-ios). Tailwind height class. */
  photoClassName?: string
  /** DISC-33: the yellow badge on a live card (Guardados > Siguiendo: «Nuevo»). */
  badge?: string
  /** VAR-16 (m-w-guardados): the small card, two to a row on a phone: the price, then «Casa · Los Ejidos». */
  compact?: boolean
  /** VAR-01: the first card of a list says «Tu conexión está lenta» when its photo is late. */
  announceSlow?: boolean
  /** DISC-33: who offers it, last line of a live card (an asesor's face or an inmobiliaria's logo). */
  by?: { name: string; photoUrl?: string; company?: boolean }
  /**
   * PUB-08 "Así la verán": the card as buyers will see it, not a link —
   * a taller photo, the yellow NUEVO badge, who offers it, and the heart
   * drawn but not a button.
   */
  preview?: {
    badge?: string
    /** "Dueño directo", or the inmobiliaria's name. */
    byLine?: string
    byCompany?: boolean
    /** Tailwind height class of the photo. */
    photoClassName?: string
  }
}

/**
 * The listing card on the web (UI-03b, board b-w-card): the list beside the
 * map, Guardados and agency pages. The whole card is one link; the heart is a
 * separate button laid over it and never opens the listing. Hover lifts the
 * card 3 px. Price in ink Gotham Bold, the brand rule for dense list cards;
 * Destacado is the gold badge, nothing louder.
 *
 * New on purpose: the live dashboard ListingCard and the explore cards keep
 * their own look until a page moves to this one.
 */
export default function ListingTile({
  listing: l, onToggleSave, saved = false, closedLabel, onHoverChange, demo, className = '', photoClassName, preview, badge, by, compact, announceSlow,
}: ListingTileProps) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [l.photoUrl])
  const closed = !!closedLabel
  const noPhoto = !l.photoUrl || broken
  const Body = preview ? 'div' : 'a'
  const ByIcon = preview?.byCompany ? Building2 : House

  return (
    <div
      data-testid="listing-tile"
      data-demo={demo === 'hover' ? 'hover' : undefined}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      className={`group/tile relative w-full rounded-card bg-white shadow-card inset-ring-1 inset-ring-border/70 ${
        preview ? '' : 'transition-[transform,box-shadow] duration-150 hover:-translate-y-[3px] hover:shadow-float data-[demo=hover]:-translate-y-[3px] data-[demo=hover]:shadow-float motion-reduce:transition-none'
      } ${className}`}
    >
      <Body
        {...(preview ? {} : { href: l.href })}
        data-demo={demo === 'focus' ? 'focus' : undefined}
        className={`block overflow-hidden rounded-card text-ink no-underline ${preview ? '' : FOCUS_RING}`}
      >
        <div className={`relative overflow-hidden bg-surface-muted ${preview?.photoClassName ?? photoClassName ?? 'h-[118px]'}`}>
          {noPhoto ? (
            <div data-testid="photo-missing" className="flex h-full w-full items-center justify-center">
              <ImageOff aria-hidden="true" className="h-7 w-7 text-ink-tertiary" strokeWidth={1.8} />
            </div>
          ) : l.photoRef && !closed ? (
            <ProgressivePhoto
              photoRef={l.photoRef}
              alt=""
              className="h-full w-full"
              width={400}
              placeholderUrl={l.placeholderUrl}
              announceSlow={announceSlow}
              onError={() => setBroken(true)}
            />
          ) : (
            <img
              src={l.photoUrl}
              alt=""
              loading="lazy"
              onError={() => setBroken(true)}
              className={`h-full w-full object-cover ${closed ? 'opacity-85 grayscale' : ''}`}
            />
          )}
          <div className="absolute left-2.5 top-2.5 flex gap-1.5">
            {(badge ?? preview?.badge) && (
              <span className="inline-flex h-6 items-center rounded-full bg-accent px-[9px] font-sans text-[11.5px] font-bold uppercase leading-none tracking-[0.6px] text-ink">
                {badge ?? preview?.badge}
              </span>
            )}
            {l.destacado && !closed && <DestacadoBadge withStar />}
            {closed && (
              <span className="inline-flex h-6 items-center rounded-full bg-ink px-[9px] font-sans text-[11.5px] font-bold uppercase leading-none tracking-[0.6px] text-white">
                {closedLabel}
              </span>
            )}
          </div>
          {!!l.offeredBy && l.offeredBy > 1 && !closed && (
            <span className="absolute bottom-2.5 left-2.5 inline-flex h-6 items-center gap-1 rounded-full bg-white px-[9px] font-sans text-[12.5px] font-medium leading-none text-ink shadow-card">
              <Users aria-hidden="true" className="h-[13px] w-[13px]" strokeWidth={2} />
              Lo ofrecen {l.offeredBy}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-0.5 px-3.5 pb-3 pt-2.5">
          <div className="flex items-baseline justify-between gap-2">
            {/* A long price («Desde US$ 182,000») steps down a size and never wraps (concept wcard). */}
            <span className={`min-w-0 truncate font-sans font-bold leading-[23px] ${l.price.length > 14 ? 'text-[16.5px]' : 'text-[18px]'} ${closed ? 'text-ink-secondary' : 'text-ink'}`}>{compact ? compactPrice(l.price) : l.price}</span>
            {l.operation && !compact && (
              <span className="shrink-0 font-sans text-label font-medium uppercase tracking-[0.6px] text-ink-secondary">
                {l.operation === 'venta' ? 'Venta' : 'Alquiler'}
              </span>
            )}
          </div>
          {compact ? (
            <span className="truncate text-[15px] leading-5 text-ink-secondary">{compactTileLine(l.typeLabel, l.address)}</span>
          ) : (
            <>
              <span className="text-[15px] leading-5">{listingFacts(l)}</span>
              <span className="truncate text-[15px] leading-5 text-ink-secondary">{l.address}</span>
            </>
          )}
          {by && !preview && (
            <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[15px] leading-5 text-ink-secondary">
              <Avatar name={by.name} photoUrl={by.photoUrl} size={20} square={by.company} className="font-serif" />
              <span className="truncate">{by.name}</span>
            </span>
          )}
          {preview?.byLine && (
            <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[15px] leading-5 text-ink-secondary">
              <ByIcon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="truncate">{preview.byLine}</span>
            </span>
          )}
        </div>
      </Body>
      {preview && (
        <span aria-hidden="true" className="absolute right-2 top-2 inline-flex size-[38px] items-center justify-center rounded-full bg-white shadow-card">
          <Heart className="h-[19px] w-[19px] text-ink" strokeWidth={2} />
        </span>
      )}
      {onToggleSave && (
        <button
          type="button"
          aria-label="Guardar"
          aria-pressed={saved}
          onClick={() => onToggleSave(!saved)}
          className={`absolute right-2 top-2 inline-flex size-[38px] cursor-pointer items-center justify-center rounded-full bg-white shadow-card ${FOCUS_RING}`}
        >
          <Heart
            aria-hidden="true"
            className={`h-[19px] w-[19px] ${saved ? 'fill-error text-error' : 'text-ink'}`}
            strokeWidth={2}
          />
        </button>
      )}
    </div>
  )
}

/** Loading: grey shapes the size of the real card. */
export function ListingTileSkeleton({ className = '' }: { className?: string }) {
  return (
    <div data-testid="listing-tile-skeleton" aria-hidden="true" className={`w-full overflow-hidden rounded-card bg-white shadow-card inset-ring-1 inset-ring-border/70 ${className}`}>
      <div className="h-[118px] bg-surface-strong" />
      <div className="flex flex-col gap-2 p-3.5">
        <div className="h-4 w-3/5 rounded-md bg-surface-strong" />
        <div className="h-3 w-4/5 rounded-md bg-surface-strong opacity-60" />
        <div className="h-3 w-1/2 rounded-md bg-surface-strong opacity-60" />
      </div>
    </div>
  )
}
