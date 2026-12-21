// WEB-CARD (ADR-102, concept K20): the ONE listing card of the website — the
// Explorar list, the map's pin card (phone and computer) and Guardados all draw
// this. What it is first («Casa en Los Ejidos» and the specs line), then a big
// photo you swipe (dots under it), the tags on the photo's corner, the heart on
// the photo, and a bottom row: Venta or Alquiler, the price in green Roboto
// Serif and one VER button. Never narrower than 260 px. The offerer and the
// address live on the property page, not here.
import { useCallback, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, Star, Users } from 'lucide-react'
import ProgressivePhoto from '@/app/components/shell/ProgressivePhoto'
import { FOCUS_RING } from '@/app/components/ui/states'
import SaveButton from '@/components/lists/SaveButton'
import { blurHashToDataUrl } from '@/lib/blurhash'
import { buildImageUrl } from '@/lib/imageUrl'
import { cardOperationLabel, cardPrice, cardSpecs, cardTags, cardTitle, type CardTagKind } from '@/lib/map/listingCardWords'
import { markListingViewed, useListingViewed } from '@/lib/viewedListings'
import type { ListingWithProperty } from '@/types/explore'

/** At most five dots, as drawn. */
export const CARD_MAX_PHOTOS = 5

const TAG_BASE = 'inline-flex h-6 items-center gap-1 rounded-full px-2.5 font-sans text-[11px] font-bold uppercase leading-none tracking-[0.6px] text-ink'
const TAG_STYLE: Record<CardTagKind, string> = {
  destacado: 'bg-boost',
  nuevo: 'bg-accent',
  viste: 'bg-white/95',
  ofrecen: 'bg-white/95',
}

interface ListingCardProps {
  item: ListingWithProperty
  /** Tailwind height class of the photo (the drawn heights: list 168–180, phone list 200–214, pin card 132–150). */
  photoClassName?: string
  className?: string
  /** Router state the opened listing gets («Volver a …»). */
  linkState?: unknown
  /** A pin chosen on the map rings its card in green. */
  highlighted?: boolean
  /** Pointer over the card (computer): the map lights this listing's pin. */
  onHover?: (hovered: boolean) => void
  /** The card floats over the map: the float shadow. */
  floating?: boolean
  /** The first card of a list says «conexión lenta» when its photo is late. */
  announceSlow?: boolean
  /** Overrides, for a feed that knows better (Guardados > Siguiendo). */
  destacado?: boolean
  nuevo?: boolean
}

export default function ListingCard({
  item, photoClassName = 'h-[176px] max-[767px]:h-[206px]', className = '', linkState, highlighted = false, onHover, floating = false, announceSlow, destacado, nuevo,
}: ListingCardProps) {
  const { listing, property } = item
  const navigate = useNavigate()
  const href = `/property/${listing.id}`
  const title = cardTitle(item)
  const price = cardPrice(item)
  const viewed = useListingViewed(listing.id)
  const tags = cardTags(item, { viewed, destacado, nuevo })

  const media = property.media
  const refs = (media?.photoKeys?.length ? media.photoKeys : media?.propertyPhotoUrls ?? []).slice(0, CARD_MAX_PHOTOS)
  const micro = media?.primaryPhotoMicroThumb
  const hash = media?.photoBlurHashes?.[0]
  const hashUrl = useMemo(() => (micro ? undefined : blurHashToDataUrl(hash)), [micro, hash])
  const placeholderUrl = micro ? `data:image/webp;base64,${micro}` : hashUrl

  const strip = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [broken, setBroken] = useState(false)
  const onScroll = useCallback(() => {
    const el = strip.current
    if (el && el.clientWidth > 0) setIndex(Math.round(el.scrollLeft / el.clientWidth))
  }, [])
  const goTo = (i: number) => strip.current?.scrollTo?.({ left: i * strip.current.clientWidth, behavior: 'smooth' })

  const open = () => markListingViewed(listing.id)
  // The photo is the big target: a tap on it (or anywhere that is not a link or a button) opens the listing.
  const onCardClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if ((e.target as HTMLElement).closest('a, button')) return
    open()
    navigate(href, linkState ? { state: linkState } : undefined)
  }

  return (
    <article
      data-testid="listing-card"
      data-listing-id={listing.id}
      onClick={onCardClick}
      onMouseEnter={onHover ? () => onHover(true) : undefined}
      onMouseLeave={onHover ? () => onHover(false) : undefined}
      className={`${floating ? 'oq-card-float' : 'oq-card'} relative @container w-full min-w-[260px] cursor-pointer rounded-[24px] bg-white p-2 text-ink ${highlighted ? 'ring-[3px] ring-secondary' : ''} ${className}`}
    >
      <Link to={href} state={linkState} onClick={open} className={`block rounded-[12px] px-2 pb-3 pt-2 no-underline ${FOCUS_RING}`}>
        <h3 data-testid="card-title" className="truncate font-sans text-base font-medium leading-[22px] text-ink">{title}</h3>
        <p data-testid="card-specs" className="truncate font-sans text-sm leading-5 text-ink-secondary">{cardSpecs(item) || ' '}</p>
      </Link>

      <div className={`relative overflow-hidden rounded-[16px] bg-surface-muted ${photoClassName}`} style={placeholderUrl ? { backgroundImage: `url(${placeholderUrl})`, backgroundSize: 'cover' } : undefined}>
        {refs.length === 0 || broken ? (
          <div data-testid="photo-missing" className="flex h-full w-full items-center justify-center font-sans text-sm text-ink-secondary">Sin foto</div>
        ) : (
          <div
            ref={strip}
            onScroll={onScroll}
            data-testid="card-photos"
            className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {refs.map((ref, i) => (
              <div key={ref} className="h-full w-full shrink-0 snap-center">
                {i === 0 ? (
                  <ProgressivePhoto photoRef={ref} alt={title} className="h-full w-full" width={600} placeholderUrl={placeholderUrl} announceSlow={announceSlow} onError={() => setBroken(true)} />
                ) : (
                  <img src={buildImageUrl(ref, { width: 600, quality: 75 })} alt={`${title}, foto ${i + 1}`} loading="lazy" draggable={false} className="h-full w-full object-cover" />
                )}
              </div>
            ))}
          </div>
        )}

        {refs.length > 1 && (
          <>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-ink/40 to-transparent" />
            <div data-testid="card-dots" className="absolute inset-x-0 bottom-1 flex justify-center">
              {refs.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Foto ${i + 1} de ${refs.length}`}
                  aria-current={i === index}
                  data-active={i === index ? '' : undefined}
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); goTo(i) }}
                  className="flex h-4 cursor-pointer items-center justify-center px-[2.5px]"
                >
                  <span className={`block h-1.5 rounded-full bg-white transition-all duration-150 ${i === index ? 'w-4' : 'w-1.5 opacity-80'}`} />
                </button>
              ))}
            </div>
          </>
        )}

        {tags.length > 0 && (
          <div data-testid="card-tags" className="pointer-events-none absolute left-2.5 right-14 top-2.5 flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span key={t.kind} data-tag={t.kind} className={`${TAG_BASE} ${TAG_STYLE[t.kind]}`}>
                {t.kind === 'destacado' && <Star aria-hidden="true" className="size-3 fill-current" strokeWidth={0} />}
                {t.kind === 'viste' && <Eye aria-hidden="true" className="size-3.5" strokeWidth={2} />}
                {t.kind === 'ofrecen' && <Users aria-hidden="true" className="size-3.5" strokeWidth={2} />}
                {t.label}
              </span>
            ))}
          </div>
        )}

        <SaveButton listingId={listing.id} variant="photo" className="absolute right-2.5 top-2.5 z-10" />
      </div>

      <div className="flex items-end justify-between gap-3 px-2 pb-1.5 pt-3">
        <div className="min-w-0">
          <p data-testid="card-operation" className="font-sans text-[11.5px] font-medium uppercase leading-4 tracking-[0.8px] text-ink-secondary">{cardOperationLabel(item)}</p>
          <p data-testid="card-price" className="whitespace-nowrap font-serif text-[22px] font-normal leading-7 text-secondary @max-[290px]:text-[19px]">
            {price.amount}
            {price.suffix && <span className="ml-1 font-sans text-sm text-ink-secondary">{price.suffix}</span>}
          </p>
        </div>
        <Link
          to={href}
          state={linkState}
          onClick={open}
          aria-label={`Ver ${title}`}
          className={`inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-secondary px-6 font-sans text-[13px] font-bold uppercase leading-none tracking-[1px] text-white no-underline hover:bg-secondary-hover ${FOCUS_RING}`}
        >
          Ver
        </Link>
      </div>
    </article>
  )
}
