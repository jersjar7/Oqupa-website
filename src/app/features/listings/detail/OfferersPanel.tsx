// DISC-04 — "Lo ofrece", the side panel of the listing page (concept board
// w-listing). One offerer until shared houses exist; then it becomes "Lo
// ofrecen N", one row per offer. A private owner is "Dueño directo": no name,
// no photo, no profile (concept rule 4). The contact button is the page's
// own (contact gate, lead recording), passed in.
import type { ReactNode } from 'react'
import { BadgeCheck, House } from 'lucide-react'
import { thumbnail } from '@/lib/imageUrl'
import type { Offerer } from './listingPageWords'

interface Props {
  offerer: Offerer
  /** "Publicado hace 2 días" */
  since: string | null
  contact: ReactNode
}

export default function OfferersPanel({ offerer, since, contact }: Props) {
  const lines = [offerer.kind === 'asesor' ? 'Asesor' : null, offerer.handledBy, since].filter(Boolean) as string[]
  return (
    <section aria-labelledby="offerers-title" className="rounded-card bg-white p-5 shadow-card inset-ring-1 inset-ring-border/70">
      <h2 id="offerers-title" className="font-serif text-[22px] font-normal leading-snug text-ink">Lo ofrece</h2>
      <div className="mt-3 flex items-center gap-3">
        {offerer.photoKey ? (
          <img src={thumbnail(offerer.photoKey)} alt="" className="h-12 w-12 flex-none rounded-full object-cover" />
        ) : offerer.kind === 'asesor' ? (
          <div aria-hidden="true" data-testid="offerer-initial" className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-green-soft font-serif text-lg text-green-d">
            {offerer.name.charAt(0).toUpperCase()}
          </div>
        ) : (
          <div aria-hidden="true" className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-green-soft text-secondary">
            <House className="h-[22px] w-[22px]" strokeWidth={1.9} />
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate font-sans text-base font-medium text-ink">{offerer.name}</p>
          {lines.map((l) => (
            <p key={l} className="font-sans text-sm text-ink-secondary">{l}</p>
          ))}
          {offerer.mvcs && (
            <p className="mt-0.5 flex items-center gap-1.5 font-sans text-sm leading-5 text-ink-secondary">
              <BadgeCheck aria-hidden="true" className="h-4 w-4 flex-none text-secondary" strokeWidth={2} />
              <span className="min-w-0 break-words">Registro MVCS N.º{'\u00a0'}{offerer.mvcs}</span>
            </p>
          )}
        </div>
      </div>
      {/* On a phone the contact bar is fixed to the screen's foot, so it takes no room here. */}
      {contact && <div className="lg:mt-4">{contact}</div>}
    </section>
  )
}
