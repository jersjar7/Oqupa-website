// LEAD-07 — "Agendar visita", the smallest booking flow. Since ASI-02 it is
// the shared SlotSheet (the move uses the same sheet) set up for a booking:
// the contact's free slots (14 days, 12 at most), an optional name for an
// anonymous contact, and the orange button that names the chosen time.
//
// COV-02 (`drawn`, concept w-contactos-slot): the one button green, and the
// times he already has crossed out — one read of his next 14 days of visits
// beside the slots, as the move does (a failed read only loses the crossing-out).
import { useMemo } from 'react'
import { getAgenda } from '@/app/features/visitas/visitasService'
import { todayKey } from '@/app/features/visitas/visitasWords'
import { bookVisit, offerVisitSlots, type Contact } from '../contactosService'
import { bookButtonLabel, listingLine, personLine } from '../contactosWords'
import SlotSheet, { type SlotSheetConfig } from './SlotSheet'

interface Props {
  /** The contact being booked; null = closed. */
  contact: Contact | null
  onClose: () => void
  /** Booked: the slot's Lima wall time ('YYYY-MM-DD HH:MM'). */
  onBooked: (local: string) => void
  /** COV-02: as drawn (green button, his taken times crossed out). Needs `uid`. */
  drawn?: boolean
  uid?: string | null
}

export default function BookVisitModal({ contact, onClose, onBooked, drawn = false, uid = null }: Props) {
  const config = useMemo<SlotSheetConfig | null>(() => contact && {
    id: contact.leadId,
    title: 'Agendar visita',
    line: `${personLine(contact)} · ${listingLine(contact)}`,
    loadSlots: drawn && uid
      ? async () => {
        const [slots, mine] = await Promise.all([offerVisitSlots(contact), getAgenda(uid, todayKey(new Date()), 14)])
        if (!slots.ok) return slots
        return { ...slots, taken: mine.ok ? mine.agenda.visits.map((v) => v.local) : [] }
      }
      : () => offerVisitSlots(contact),
    commit: (slot, typedName, idempotencyKey) => bookVisit({ row: contact, slotToken: slot.token, buyerName: typedName, idempotencyKey }),
    buttonLabel: bookButtonLabel,
    askName: contact.name === null,
    ...(drawn ? { buttonVariant: 'main' as const } : {}),
  }, [contact, drawn, uid])
  return <SlotSheet config={config} onClose={onClose} onDone={onBooked} />
}
