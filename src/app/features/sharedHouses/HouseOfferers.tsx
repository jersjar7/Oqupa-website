// DISC-37 — who offers a shared house, on its listing page.
//   Computer (w-listing): a side panel «Lo ofrecen N · lo más reciente primero»,
//     one equal row per offer — face, name, line, its time on its own line, its
//     price and its WhatsApp.
//   Phone (m-w-listing, m-w-offerers): a row «Lo ofrecen 2 · De US$ … a …» under
//     the facts; it opens a sheet with one card per offer (WhatsApp and the phone).
//   A closed offer while others still offer the house (m-w-offerclosed): one
//     line on top, never "se vendió" (spec 02 §4.3 #18).
// A private owner is only «Dueño directo» (concept rule 4). The contact itself
// is the page's own (contact gate, lead recording), passed in as onContact.
import { ChevronRight, Info, Phone } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { OffererAvatar } from '@/app/features/listings/detail/OfferersPanel'
import { choosingLine, offererOf, priceWithPeriod, type Offerer } from '@/app/features/listings/detail/listingPageWords'
import type { Listing } from '@/types/listing'
import type { ReactNode } from 'react'
import { offerAgo, type HouseDoc } from './sharedHouse'
import { usePhoneSharedHouses } from './phoneSharedHouses'

export interface OfferRow {
  listing: Listing
  offerer: Offerer
  /** Its own price: "US$ 185,000". */
  price: string
  /** "hace 2 días", from the house's server time. */
  ago: string | null
  /** A company offer nobody attends yet: its line instead of a contact. */
  choosing: string | null
}

/** The rows, in the offers' order (newest first). */
export function offerRowsOf(offers: Listing[], house: HouseDoc | null, now: number = Date.now()): OfferRow[] {
  return offers.map((listing) => ({
    listing,
    offerer: offererOf(listing),
    price: priceWithPeriod(listing.price, listing.operationType),
    ago: offerAgo(house?.offers[listing.id]?.publishedAt ?? listing.publishedAt?.getTime(), now),
    choosing: choosingLine(listing),
  }))
}

const linesOf = (o: Offerer) => [o.kind === 'asesor' ? 'Asesor' : null, o.handledBy].filter(Boolean) as string[]

interface ContactProps {
  onContact: (listing: Listing) => void
  /** The offer whose contact is being opened. */
  busyId: string | null
  /** What the page shows under an offer once its number was handed over (the old reveal). */
  revealed?: (listing: Listing) => ReactNode
}

export function HouseOfferersPanel({ rows, onContact, busyId, revealed }: { rows: OfferRow[] } & ContactProps) {
  const title = `Lo ofrecen ${rows.length}`
  return (
    <section aria-labelledby="house-offerers-title" className="rounded-card bg-white p-5 shadow-card inset-ring-1 inset-ring-border/70">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="house-offerers-title" className="font-serif text-[22px] font-normal leading-snug text-ink">{title}</h2>
        <span className="font-sans text-sm text-ink-secondary">lo más reciente primero</span>
      </div>
      <p className="mb-1 mt-0.5 font-sans text-sm text-ink-secondary">Es la misma casa. Elige con quién hablar.</p>
      <ul>
        {rows.map((r, i) => (
          <li key={r.listing.id} className={`py-3 ${i ? 'border-t border-border' : ''}`}>
            <div className="flex items-start gap-3">
              <OffererAvatar offerer={r.offerer} size={42} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-sans text-[15px] font-medium text-ink">{r.offerer.name}</p>
                {linesOf(r.offerer).map((l) => (
                  <p key={l} className="font-sans text-[13px] leading-[18px] text-ink-secondary">{l}</p>
                ))}
                {r.ago && <p className="whitespace-nowrap font-sans text-[13px] leading-[18px] text-ink-secondary">{r.ago}</p>}
              </div>
              <div className="flex flex-none flex-col items-end gap-1.5">
                <span className="whitespace-nowrap font-sans text-base font-bold text-ink">{r.price}</span>
                {!r.choosing && (
                  <button
                    type="button"
                    onClick={() => onContact(r.listing)}
                    disabled={busyId !== null}
                    aria-busy={busyId === r.listing.id}
                    aria-label={`WhatsApp, ${r.offerer.name}`}
                    className={`inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary px-3 font-sans text-xs font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d disabled:cursor-wait disabled:opacity-70 ${FOCUS_RING}`}
                  >
                    <WhatsAppGlyph size={15} /> WhatsApp
                  </button>
                )}
              </div>
            </div>
            {r.choosing && <p className="mt-2 font-sans text-sm text-ink-secondary">{r.choosing}</p>}
            {revealed?.(r.listing)}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The phone's row under the facts: the first offerer's face over a house, «Lo ofrecen 2», the range. */
export function HouseOffersRow({ rows, range, onOpen }: { rows: OfferRow[]; range: string | null; onOpen: () => void }) {
  const faces = rows.slice(0, 2)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className={`flex w-full cursor-pointer items-center gap-3 rounded-card bg-white px-3.5 py-3.5 text-left shadow-card inset-ring-1 inset-ring-border/70 ${FOCUS_RING}`}
    >
      <span className="flex flex-none items-center" aria-hidden="true">
        {faces.map((r, i) => (
          <span key={r.listing.id} className={`rounded-full ${i ? '-ml-2 ring-2 ring-white' : ''}`}>
            <OffererAvatar offerer={r.offerer} size={36} />
          </span>
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium text-ink">Lo ofrecen {rows.length}</span>
        {range && <span className="block truncate font-sans text-sm text-ink-secondary">{range}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 flex-none text-ink-secondary" />
    </button>
  )
}

/** The phone's sheet: one card per offer, newest first. */
export function HouseOffersSheet({ open, onClose, rows, onContact, busyId, revealed }: { open: boolean; onClose: () => void; rows: OfferRow[] } & ContactProps) {
  // VAR-13 (m-w-offerers): the drawn sheet has a grab bar and no ×; the backdrop, Esc and swipe-less VoiceOver close it.
  const drawn = usePhoneSharedHouses()
  return (
    <Modal isOpen={open} onClose={onClose} title={`Lo ofrecen ${rows.length}`} placement="sheet" surface="white" grabber={drawn} hideClose={drawn}>
      <p className="-mt-1 font-sans text-sm text-ink-secondary">Es la misma casa. Elige con quién quieres hablar; el precio puede variar.</p>
      <ul className="mt-3.5 flex max-h-[60dvh] flex-col gap-2.5 overflow-y-auto">
        {rows.map((r) => (
          <li key={r.listing.id} className="rounded-card bg-white p-3.5 inset-ring-1 inset-ring-border">
            <div className="flex items-center gap-3">
              <OffererAvatar offerer={r.offerer} size={46} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-sans text-base font-medium text-ink">{r.offerer.name}</p>
                {linesOf(r.offerer).map((l) => (
                  <p key={l} className="font-sans text-sm text-ink-secondary">{l}</p>
                ))}
              </div>
              <div className="flex flex-none flex-col items-end">
                <span className="whitespace-nowrap font-sans text-base font-medium text-ink">{r.price}</span>
                {r.ago && <span className="whitespace-nowrap font-sans text-[13px] text-ink-secondary">{r.ago}</span>}
              </div>
            </div>
            {r.choosing ? (
              <p className="mt-3 font-sans text-sm text-ink-secondary">{r.choosing}</p>
            ) : (
              <div className="mt-3 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => onContact(r.listing)}
                  disabled={busyId !== null}
                  aria-busy={busyId === r.listing.id}
                  aria-label={`WhatsApp, ${r.offerer.name}`}
                  className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-secondary px-4 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d disabled:cursor-wait disabled:opacity-70 ${FOCUS_RING}`}
                >
                  <WhatsAppGlyph size={18} /> WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => onContact(r.listing)}
                  disabled={busyId !== null}
                  aria-label={`Llamar, ${r.offerer.name}`}
                  className={`inline-flex size-11 flex-none items-center justify-center rounded-full bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft disabled:cursor-wait disabled:opacity-70 ${FOCUS_RING}`}
                >
                  <Phone aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={2} />
                </button>
              </div>
            )}
            {revealed?.(r.listing)}
          </li>
        ))}
      </ul>
    </Modal>
  )
}

/** m-w-offerclosed: «Este anunciante ya no la ofrece · La ofrecen otros 2.» Ink on soft yellow, never yellow text. */
export function OfferClosedLine({ others }: { others: number }) {
  return (
    <div role="status" className="mb-4 flex items-start gap-2.5 rounded-[14px] bg-yellow-soft px-3.5 py-3">
      <Info aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-ink" strokeWidth={2} />
      <div className="min-w-0">
        <p className="font-sans text-[15.5px] font-medium text-ink">Este anunciante ya no la ofrece</p>
        {others >= 2 && <p className="font-sans text-sm text-ink">La ofrecen otros {others}.</p>}
      </div>
    </div>
  )
}

/** PUB-21b (A17 w-listing-soldclaim): the same soft-yellow line, while a «se vendió» claim runs. Contact stays. */
export function SoldClaimLine({ text }: { text: string }) {
  return (
    <div role="status" className="mb-4 flex items-start gap-2.5 rounded-[14px] bg-yellow-soft px-3.5 py-3">
      <Info aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-ink" strokeWidth={2} />
      <p className="min-w-0 font-sans text-[15.5px] font-medium text-ink">{text}</p>
    </div>
  )
}
