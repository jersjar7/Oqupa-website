// LEAD-07 — one contact on Visitas → Contactos: the listing photo, who (or
// "Persona interesada"), which listing (or "Publicación eliminada"), how they
// came, VISITA AGENDADA when one was booked, and AGENDAR VISITA only where the
// server says canBook. Green outline button, so the list is not a wall of orange.
import { Fragment, useState } from 'react'
import { House } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { thumbnail } from '@/lib/imageUrl'
import type { Contact } from '../contactosService'
import { howParts, listingLine, personLine } from '../contactosWords'

export default function ContactRow({ contact, now, onBook }: { contact: Contact; now: Date; onBook: (c: Contact) => void }) {
  // An R2 key goes through the CDN; a legacy https URL is used as it is
  // (imageUrl's rule). A photo that fails to load falls back to the house tile.
  const src = contact.listing.photo ? thumbnail(contact.listing.photo) : ''
  const [failed, setFailed] = useState<string | null>(null)
  const photo = src && failed !== src ? src : ''
  return (
    <li className="rounded-2xl border border-border bg-white p-3 shadow-card sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 basis-[240px] items-start gap-3">
          {photo ? (
            <img src={photo} alt="" loading="lazy" onError={() => setFailed(photo)} className="size-14 shrink-0 rounded-xl bg-surface-muted object-cover" />
          ) : (
            <span data-testid="no-photo" aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-tertiary">
              <House className="h-6 w-6" strokeWidth={1.8} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-sans text-[15.5px] font-medium leading-5 text-ink">{personLine(contact)}</p>
            <p className="mt-0.5 truncate text-sm leading-5 text-ink-secondary">{listingLine(contact)}</p>
            {/* Lines break only between the parts: "Hace 3 min" or "11 dic" never splits. */}
            <p className="mt-0.5 text-sm leading-5 text-ink-secondary">
              {howParts(contact, now).map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && ' · '}
                  <span className="whitespace-nowrap">{part}</span>
                </Fragment>
              ))}
            </p>
            {contact.hasVisit && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 font-sans text-xs font-medium uppercase tracking-[0.5px] text-secondary">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-secondary" />
                Visita agendada
              </p>
            )}
          </div>
        </div>
        {contact.canBook && (
          <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => onBook(contact)}>
            Agendar visita
          </Button>
        )}
      </div>
    </li>
  )
}
