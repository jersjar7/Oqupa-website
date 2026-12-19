// COV-02 — Visitas → Contactos as drawn (concept w-contactos, F30), behind
// `webConceptAlign`: one white table — PERSONA (the initial in a round, or a
// person icon when unnamed), PROPIEDAD (photo and title), QUÉ PASÓ (how they
// came, «hace 12 min» mid-line; VISITA AGENDADA; «Publicación no activa») and
// the outline AGENDAR VISITA. Below a computer's width each row stacks.
// The same rows and the same server answer as LEAD-07's ContactRow.
//
// COV-01b: VISITA AGENDADA carries the booked visit's day and time
// («VISITA AGENDADA · LUN 7 DIC, 17:00») when `lead.list` sends them.
import { Fragment, useState } from 'react'
import { House, UserRound } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { thumbnail } from '@/lib/imageUrl'
import type { Contact } from '../contactosService'
import { AGENDA_ELSEWHERE, LISTING_INACTIVE, bookedWhenOf, howParts, listingLine, personInitial, personLine } from '../contactosWords'

const HEAD = 'font-sans text-[13px] font-medium uppercase tracking-[1px] text-ink-secondary'
// PERSONA · PROPIEDAD · QUÉ PASÓ · the action — the drawing's proportions.
const GRID = 'lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1fr)_minmax(0,1.6fr)_232px] lg:items-center lg:gap-x-6'

export default function ContactsTable({ contacts, now, onBook }: { contacts: Contact[]; now: Date; onBook: (c: Contact) => void }) {
  return (
    <div className="rounded-[20px] border border-border bg-white px-4 shadow-light sm:px-6">
      <div aria-hidden="true" className={`hidden border-b border-border pt-5 pb-3.5 ${GRID}`}>
        <span className={HEAD}>Persona</span>
        <span className={HEAD}>Propiedad</span>
        <span className={HEAD}>Qué pasó</span>
        <span />
      </div>
      <ul aria-label="Contactos" className="divide-y divide-border">
        {contacts.map((c) => <Row key={c.leadId} contact={c} now={now} onBook={onBook} />)}
      </ul>
    </div>
  )
}

function Row({ contact, now, onBook }: { contact: Contact; now: Date; onBook: (c: Contact) => void }) {
  // An R2 key goes through the CDN; a legacy https URL as it is. A photo that
  // fails to load falls back to the house tile.
  const src = contact.listing.photo ? thumbnail(contact.listing.photo) : ''
  const [failed, setFailed] = useState<string | null>(null)
  const photo = src && failed !== src ? src : ''
  const initial = personInitial(contact)
  const canBook = contact.canBook && contact.listing.active
  return (
    <li className={`flex flex-col gap-3 py-4 ${GRID}`}>
      {/* PERSONA */}
      <div className="flex min-w-0 items-center gap-3">
        {initial ? (
          <span data-testid="contact-initial" aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted font-sans text-[17px] font-medium text-ink-secondary">
            {initial}
          </span>
        ) : (
          <span data-testid="contact-person-icon" aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">
            <UserRound className="size-5" strokeWidth={1.8} />
          </span>
        )}
        <p className="min-w-0 font-sans text-[16px] font-medium leading-[22px] text-ink [overflow-wrap:anywhere]">{personLine(contact)}</p>
      </div>

      {/* PROPIEDAD */}
      <div className="flex min-w-0 items-center gap-3">
        {photo ? (
          <img src={photo} alt="" decoding="async" onError={() => setFailed(photo)} className="h-[46px] w-14 shrink-0 rounded-lg bg-surface-muted object-cover" />
        ) : (
          <span data-testid="no-photo" aria-hidden="true" className="flex h-[46px] w-14 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-tertiary">
            <House className="size-5" strokeWidth={1.8} />
          </span>
        )}
        <p className="min-w-0 text-[15.5px] leading-5 text-ink [overflow-wrap:anywhere]">{listingLine(contact)}</p>
      </div>

      {/* QUÉ PASÓ — lines break only between the parts, after the "·". */}
      <div className="min-w-0">
        <p className="text-[15.5px] leading-[22px] text-ink">
          {howParts(contact, now, { drawn: true }).map((part, i, all) => (
            <Fragment key={i}>
              {i > 0 && ' '}
              <span className="whitespace-nowrap">{i < all.length - 1 ? `${part} ·` : part}</span>
            </Fragment>
          ))}
        </p>
        {contact.listing.title !== null && !contact.listing.active && (
          <p className="text-[15px] leading-[22px] text-ink-secondary">{LISTING_INACTIVE}</p>
        )}
        {contact.agendaElsewhere && contact.listing.active && (
          <p className="text-[15px] leading-[22px] text-ink-secondary">{AGENDA_ELSEWHERE}</p>
        )}
        {contact.hasVisit && (
          <p data-testid="contact-booked" className="mt-1 flex items-start gap-1.5 font-sans text-[13px] font-medium uppercase leading-5 tracking-[1px] text-secondary">
            <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary" />
            {/* COV-01b: the day and time never split across lines (design r1). */}
            <span>Visita agendada{bookedWhenOf(contact.visitLocal ?? null) && <> · <span className="whitespace-nowrap">{bookedWhenOf(contact.visitLocal ?? null)}</span></>}</span>
          </p>
        )}
      </div>

      {/* The action, or nothing. */}
      <div className="lg:flex lg:justify-end">
        {canBook && (
          <Button variant="outline" size="sm" className="w-full lg:w-[232px]" onClick={() => onBook(contact)}>
            {contact.hasVisit ? 'Agendar otra visita' : 'Agendar visita'}
          </Button>
        )}
      </div>
    </li>
  )
}
