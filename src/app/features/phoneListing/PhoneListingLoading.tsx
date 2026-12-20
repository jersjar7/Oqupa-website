// VAR-03 (concept m-w-listing-loading, W-L14) — the true first screen from a
// WhatsApp link, for the half-second before the page fills. The title, price
// and contact bar are real from the first moment (the server put them in the
// HTML; here they are read from it); the photo and facts are grey shapes in
// their exact places.
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { PHONE_LISTING_WORDS, type FirstPaint } from './phoneListing'

const SK = 'rounded-lg bg-surface-strong'

export default function PhoneListingLoading({ first }: { first: FirstPaint | null }) {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando propiedad" className="min-h-screen bg-background pb-28 pt-20 md:hidden">
      <div className="h-[262px] bg-surface-strong" aria-hidden="true" />
      <div className="px-4 pt-3.5">
        <div className="flex gap-2" aria-hidden="true">
          <div className="h-6 w-[60px] rounded-full bg-surface-strong" />
          <div className="h-6 w-[120px] rounded-full bg-surface-strong" />
        </div>
        {first ? (
          <>
            <p className="mt-3 font-serif text-[29px] font-normal leading-tight text-secondary">{first.price}</p>
            <h1 className="mt-0.5 font-sans text-base text-ink">{first.title}</h1>
          </>
        ) : (
          <div className="mt-3 flex flex-col gap-2" aria-hidden="true">
            <div className={`${SK} h-8 w-[45%]`} />
            <div className={`${SK} h-5 w-[60%]`} />
          </div>
        )}
        <div className={`${SK} mt-2.5 h-3.5 w-[62%]`} aria-hidden="true" />
        <div className="mt-3.5 flex gap-2.5 rounded-[18px] bg-white p-4 shadow-card" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="size-[22px] rounded-full bg-surface-strong" />
              <div className="h-3 w-[34px] rounded bg-surface-strong" />
            </div>
          ))}
        </div>
        <div className={`${SK} mt-3 h-16 rounded-2xl`} aria-hidden="true" />
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-border bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-float">
        <p className="min-w-0 flex-1 truncate font-sans text-lg font-bold text-ink">{first?.price ?? ''}</p>
        <span aria-disabled="true" className="inline-flex h-12 flex-none items-center justify-center gap-2 whitespace-nowrap rounded-full bg-secondary px-5 font-sans text-button font-bold uppercase tracking-[1px] text-white">
          <WhatsAppGlyph size={19} /> {PHONE_LISTING_WORDS.contact}
        </span>
      </div>
    </div>
  )
}
