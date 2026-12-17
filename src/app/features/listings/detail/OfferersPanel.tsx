// DISC-04 — "Lo ofrece", the side panel of the listing page (concept board
// w-listing). One offerer until shared houses exist; then it becomes "Lo
// ofrecen N", one row per offer. A private owner is "Dueño directo": no name,
// no photo, no profile (concept rule 4). The contact button is the page's
// own (contact gate, lead recording), passed in.
import type { ReactNode } from 'react'
import { BadgeCheck, Clock, House } from 'lucide-react'
import { thumbnail } from '@/lib/imageUrl'
import type { Offerer } from './listingPageWords'

interface Props {
  offerer: Offerer
  /** "Publicado hace 2 días" */
  since: string | null
  contact: ReactNode
  /** ALN-05 (w-listing-reserved): a yellow card above the contact, e.g. «Está reservada». */
  notice?: { title: string; line: string } | null
  /** ALN-05 (w-listing-agent): one line above the contact. */
  note?: string | null
}

/** The offerer's face: an asesor's photo or initial; a private owner, a house mark (never a photo). */
export function OffererAvatar({ offerer, size = 48 }: { offerer: Offerer; size?: number }) {
  const box = { width: size, height: size }
  if (offerer.photoKey) return <img src={thumbnail(offerer.photoKey)} alt="" style={box} className="flex-none rounded-full object-cover" />
  if (offerer.kind === 'asesor') {
    return (
      <div aria-hidden="true" data-testid="offerer-initial" style={{ ...box, fontSize: Math.round(size * 0.38) }} className="flex flex-none items-center justify-center rounded-full bg-green-soft font-serif text-green-d">
        {offerer.name.charAt(0).toUpperCase()}
      </div>
    )
  }
  return (
    <div aria-hidden="true" style={box} className="flex flex-none items-center justify-center rounded-full bg-green-soft text-secondary">
      <House style={{ width: Math.round(size * 0.46), height: Math.round(size * 0.46) }} strokeWidth={1.9} />
    </div>
  )
}

export default function OfferersPanel({ offerer, since, contact, notice = null, note = null }: Props) {
  const lines = [offerer.kind === 'asesor' ? 'Asesor' : null, offerer.handledBy, since].filter(Boolean) as string[]
  return (
    <section aria-labelledby="offerers-title" className="rounded-card bg-white p-5 shadow-card inset-ring-1 inset-ring-border/70">
      <h2 id="offerers-title" className="font-serif text-[22px] font-normal leading-snug text-ink">Lo ofrece</h2>
      <div className="mt-3 flex items-center gap-3">
        <OffererAvatar offerer={offerer} />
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
      {notice && (
        <div role="status" data-testid="offerers-notice" className="mt-4 flex items-start gap-3 rounded-[14px] bg-yellow-soft px-4 py-3.5">
          <Clock aria-hidden="true" className="mt-0.5 h-[22px] w-[22px] flex-none text-ink" strokeWidth={2} />
          <div className="min-w-0">
            <p className="font-sans text-[15.5px] font-medium leading-[22px] text-ink">{notice.title}</p>
            <p className="font-sans text-sm leading-5 text-ink">{notice.line}</p>
          </div>
        </div>
      )}
      {note && <p className="mt-3.5 font-sans text-sm leading-5 text-ink">{note}</p>}
      {/* On a phone the contact bar is fixed to the screen's foot, so it takes no room here. */}
      {contact && <div className="lg:mt-4">{contact}</div>}
    </section>
  )
}
