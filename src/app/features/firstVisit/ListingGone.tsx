// GAP-01 (concept A26 w-gone on a computer, L31 m-w-notfound on a phone): a
// link to a listing that is no longer on Oqupa — the app's words (B32) and
// one way on, the map. A white card in the middle on a computer; the words
// alone near the top on a phone. Search engines still get a 404 from the
// server (renderListingMeta), which this page does not change.
import { Link } from 'react-router-dom'
import { House } from 'lucide-react'
import PublicTabBar from '@/app/components/shell/PublicTabBar'
import { usePhoneListing } from '@/app/features/phoneListing/phoneListing'

export default function ListingGone() {
  // VAR-03 (m-w-notfound): the tab bar stays, to keep exploring (a live listing's page has none).
  const phoneListing = usePhoneListing()
  return (
    <>
    <div className="flex min-h-screen justify-center bg-background px-7 pt-[150px] pb-16 md:items-center md:px-4 md:pt-20">
      <div className="flex w-full max-w-[560px] flex-col items-center gap-3 text-center md:rounded-[var(--radius-card)] md:bg-white md:p-12 md:shadow-card">
        <span aria-hidden="true" className="mb-1 flex size-[76px] items-center justify-center rounded-full bg-green-soft text-secondary">
          <House className="h-[38px] w-[38px]" strokeWidth={1.8} />
        </span>
        <h1 className="font-serif text-[22px] font-normal leading-[28px] text-ink [text-wrap:balance] md:text-[30px] md:leading-9">
          Esta propiedad ya no está en Oqupa
        </h1>
        <p className="font-sans text-[15.5px] leading-[22px] text-ink-secondary md:text-base">Hay otras parecidas en el mapa.</p>
        <Link
          to="/explorar"
          className="mt-2.5 inline-flex h-[52px] items-center rounded-full bg-secondary px-[22px] font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
        >
          Ver el mapa
        </Link>
      </div>
    </div>
    {phoneListing && <PublicTabBar />}
    </>
  )
}
