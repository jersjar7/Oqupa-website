// LEAD-07 — "Agendar visita", the smallest booking flow (ASI-01 builds the
// full agenda later). The shared Modal as a bottom sheet on a phone. Asks the
// server for free slots on open; day chips (only days with slots), a 4-column
// grid of times, an optional name for an anonymous contact, and one orange
// button that names the chosen time. A refusal is shown as the server wrote
// it; a refusal about the time offers the slots again.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Modal, Spinner, TextField } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { bookVisit, offerVisitSlots, type Contact, type Slot } from '../contactosService'
import {
  NO_SLOTS, bookButtonLabel, dayChipLabel, dayKeyOf, isSlotRefusal, listingLine, personLine, timeOf,
} from '../contactosWords'

type Load = { phase: 'loading' } | { phase: 'refused'; message: string } | { phase: 'ready'; slots: Slot[] }

interface Props {
  /** The contact being booked; null = closed. */
  contact: Contact | null
  onClose: () => void
  /** Booked: the slot's Lima wall time ('YYYY-MM-DD HH:MM'). */
  onBooked: (local: string) => void
}

export default function BookVisitModal({ contact, onClose, onBooked }: Props) {
  return (
    <Modal isOpen={contact !== null} onClose={onClose} title="Agendar visita" placement="sheet">
      {contact && <BookVisitBody key={contact.leadId} contact={contact} onBooked={onBooked} />}
    </Modal>
  )
}

const CHIP = `inline-flex h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full font-sans text-[15px] font-medium leading-none transition-colors ${FOCUS_RING}`
const CHIP_IDLE = 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted'
const CHIP_ON = 'bg-secondary text-white'

function BookVisitBody({ contact, onBooked }: { contact: Contact; onBooked: (local: string) => void }) {
  const [load, setLoad] = useState<Load>({ phase: 'loading' })
  const [day, setDay] = useState<string | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [booking, setBooking] = useState(false)
  // The request key, kept for a retry of the same booking after a lost
  // request; a new one after any answer from the server or a new choice.
  const key = useRef<{ for: string; value: string } | null>(null)
  const inFlight = useRef(false)
  const alive = useRef(true)
  // Set again on every mount: React's StrictMode unmounts and remounts once in
  // dev, and a flag only ever cleared would drop every answer (the endless spinner).
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const fetchSlots = useCallback(async () => {
    setLoad({ phase: 'loading' })
    setSlot(null)
    const out = await offerVisitSlots(contact)
    if (!alive.current) return
    if (!out.ok) {
      setLoad({ phase: 'refused', message: out.message })
      return
    }
    setLoad({ phase: 'ready', slots: out.slots })
    setDay(out.slots[0] ? dayKeyOf(out.slots[0].local) : null)
  }, [contact])

  useEffect(() => { void fetchSlots() }, [fetchSlots])

  const now = new Date()
  const days = useMemo(() => {
    if (load.phase !== 'ready') return []
    return [...new Set(load.slots.map((s) => dayKeyOf(s.local)))]
  }, [load])
  const times = load.phase === 'ready' ? load.slots.filter((s) => dayKeyOf(s.local) === day) : []

  const book = async () => {
    if (!slot || inFlight.current) return
    const typed = contact.name === null ? name.trim() : ''
    const what = `${slot.token}\u0000${typed}`
    if (key.current?.for !== what) key.current = { for: what, value: newIdempotencyKey() }
    inFlight.current = true
    setBooking(true)
    setError(null)
    const out = await bookVisit({ row: contact, slotToken: slot.token, buyerName: typed, idempotencyKey: key.current.value })
    inFlight.current = false
    if (!alive.current) return
    setBooking(false)
    if (out.ok) {
      onBooked(slot.local)
      return
    }
    setError(out.message)
    // Answered by the server: the next try is a new request.
    if (out.code !== 'error') key.current = null
    if (isSlotRefusal(out.message)) void fetchSlots()
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] leading-5 text-ink-secondary">{`${personLine(contact)} · ${listingLine(contact)}`}</p>

      {load.phase === 'loading' && (
        <div className="flex justify-center py-6"><Spinner size="md" /></div>
      )}

      {load.phase === 'refused' && (
        <p role="alert" className="text-[15px] leading-5 text-error-strong">{load.message}</p>
      )}

      {load.phase === 'ready' && load.slots.length === 0 && (
        <p className="text-[15px] leading-5 text-ink-secondary">{NO_SLOTS}</p>
      )}

      {load.phase === 'ready' && load.slots.length > 0 && (
        <>
          <div role="group" aria-label="Día" className="flex flex-wrap gap-2">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === day}
                onClick={() => { setDay(d); if (slot && dayKeyOf(slot.local) !== d) setSlot(null) }}
                className={`${CHIP} px-4 ${d === day ? CHIP_ON : CHIP_IDLE}`}
              >
                {dayChipLabel(d, now)}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Hora" className="grid grid-cols-4 gap-2">
            {times.map((s) => (
              <button
                key={s.token}
                type="button"
                aria-pressed={slot?.token === s.token}
                onClick={() => { setSlot(s); setError(null) }}
                className={`${CHIP} w-full px-1 ${slot?.token === s.token ? CHIP_ON : CHIP_IDLE}`}
              >
                {timeOf(s.local)}
              </button>
            ))}
          </div>
          {contact.name === null && (
            <TextField
              label="Nombre (opcional)"
              placeholder="Cómo se llama"
              autoComplete="off"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {error && <p role="alert" className="text-[15px] leading-5 text-error-strong">{error}</p>}
          <Button variant="publish" className="w-full" disabled={!slot} isLoading={booking} onClick={() => void book()}>
            {bookButtonLabel(slot?.local ?? null, now)}
          </Button>
        </>
      )}
    </div>
  )
}
