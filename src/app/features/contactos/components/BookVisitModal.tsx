// LEAD-07 — "Agendar visita", the smallest booking flow. Since ASI-02 it is
// the shared SlotSheet (the move uses the same sheet) set up for a booking:
// the contact's free slots (14 days, 12 at most), an optional name for an
// anonymous contact, and the orange button that names the chosen time.
import { useMemo } from 'react'
import { bookVisit, offerVisitSlots, type Contact } from '../contactosService'
import { bookButtonLabel, listingLine, personLine } from '../contactosWords'
import SlotSheet, { type SlotSheetConfig } from './SlotSheet'

interface Props {
  /** The contact being booked; null = closed. */
  contact: Contact | null
  onClose: () => void
  /** Booked: the slot's Lima wall time ('YYYY-MM-DD HH:MM'). */
  onBooked: (local: string) => void
}

export default function BookVisitModal({ contact, onClose, onBooked }: Props) {
  const config = useMemo<SlotSheetConfig | null>(() => contact && {
    id: contact.leadId,
    title: 'Agendar visita',
    line: `${personLine(contact)} · ${listingLine(contact)}`,
    loadSlots: () => offerVisitSlots(contact),
    commit: (slot, typedName, idempotencyKey) => bookVisit({ row: contact, slotToken: slot.token, buyerName: typedName, idempotencyKey }),
    buttonLabel: bookButtonLabel,
    askName: contact.name === null,
  }, [contact])
  return <SlotSheet config={config} onClose={onClose} onDone={onBooked} />
}
