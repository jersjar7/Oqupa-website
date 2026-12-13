// LEAD-07's "Agendar visita" sheet, made general for ASI-02 so a move uses the
// very same sheet (the app does the same: one booking sheet, ASI-01 decision
// 5). The shared Modal as a bottom sheet on a phone. Asks the server for free
// slots on open; day chips (only days with slots), a 4-column grid of times,
// optionally the times already taken that day crossed out (board b-ai-slots),
// an optional name, a note, and one button that names the chosen time. A
// refusal is shown as the server wrote it; a refusal about the time offers the
// slots again.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Modal, Spinner, TextField } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import type { Failure, Slot } from '../contactosService'
import { NO_SLOTS, dayChipLabel, dayKeyOf, isSlotRefusal, timeOf } from '../contactosWords'

export interface SlotSheetConfig {
  /** Changes when the sheet is for something else: the body starts again. */
  id: string
  title: string
  /** The line under the title ("Persona interesada · Casa en Castilla"). */
  line: string
  /** The free times; `taken` adds times found taken while loading (a move reads 14 days of visits). */
  loadSlots: () => Promise<{ ok: true; slots: Slot[]; taken?: string[] } | Failure>
  /** Books or moves. Same key for a retry after a lost request, a new one after an answer. */
  commit: (slot: Slot, typedName: string, idempotencyKey: string) => Promise<{ ok: true } | Failure>
  buttonLabel: (local: string | null, now: Date) => string
  buttonVariant?: 'publish' | 'main'
  /** Ask "NOMBRE (OPCIONAL)" (an anonymous contact's booking). */
  askName?: boolean
  /** Lima wall times ('YYYY-MM-DD HH:MM') already taken: crossed out, not tappable. */
  taken?: string[]
  /** A note above the button (the move's WhatsApp line). */
  note?: ReactNode
}

interface Props {
  config: SlotSheetConfig | null
  onClose: () => void
  /** Done: the slot's Lima wall time. */
  onDone: (local: string) => void
}

export default function SlotSheet({ config, onClose, onDone }: Props) {
  return (
    <Modal isOpen={config !== null} onClose={onClose} title={config?.title} placement="sheet">
      {config && <SlotSheetBody key={config.id} config={config} onDone={onDone} />}
    </Modal>
  )
}

type Load = { phase: 'loading' } | { phase: 'refused'; message: string } | { phase: 'ready'; slots: Slot[]; taken: string[] }

const CHIP = `inline-flex h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full font-sans text-[15px] font-medium leading-none transition-colors ${FOCUS_RING}`
const CHIP_IDLE = 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted'
const CHIP_ON = 'bg-secondary text-white'
const CHIP_TAKEN = 'inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full bg-surface-muted font-sans text-[15px] font-medium leading-none text-ink-tertiary line-through decoration-1'

function SlotSheetBody({ config, onDone }: { config: SlotSheetConfig; onDone: (local: string) => void }) {
  const [load, setLoad] = useState<Load>({ phase: 'loading' })
  const [day, setDay] = useState<string | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // The request key, kept for a retry of the same request after a lost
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

  const { loadSlots } = config
  const fetchSlots = useCallback(async () => {
    setLoad({ phase: 'loading' })
    setSlot(null)
    const out = await loadSlots()
    if (!alive.current) return
    if (!out.ok) {
      setLoad({ phase: 'refused', message: out.message })
      return
    }
    setLoad({ phase: 'ready', slots: out.slots, taken: out.taken ?? [] })
    setDay(out.slots[0] ? dayKeyOf(out.slots[0].local) : null)
  }, [loadSlots])

  useEffect(() => { void fetchSlots() }, [fetchSlots])

  const now = new Date()
  const days = useMemo(() => {
    if (load.phase !== 'ready') return []
    return [...new Set(load.slots.map((s) => dayKeyOf(s.local)))]
  }, [load])
  // The day's free times and, crossed out, the times already taken that day.
  const cells = useMemo(() => {
    if (load.phase !== 'ready' || !day) return []
    const free = load.slots.filter((s) => dayKeyOf(s.local) === day).map((s) => ({ local: s.local, slot: s as Slot | null }))
    const freeTimes = new Set(free.map((c) => c.local))
    const taken = [...new Set([...(config.taken ?? []), ...load.taken])].filter((l) => dayKeyOf(l) === day && !freeTimes.has(l)).map((local) => ({ local, slot: null }))
    return [...free, ...taken].sort((a, b) => a.local.localeCompare(b.local))
  }, [load, day, config.taken])

  const go = async () => {
    if (!slot || inFlight.current) return
    const typed = config.askName ? name.trim() : ''
    const what = `${slot.token}\u0000${typed}`
    if (key.current?.for !== what) key.current = { for: what, value: newIdempotencyKey() }
    inFlight.current = true
    setBusy(true)
    setError(null)
    const out = await config.commit(slot, typed, key.current.value)
    inFlight.current = false
    if (!alive.current) return
    setBusy(false)
    if (out.ok) {
      onDone(slot.local)
      return
    }
    setError(out.message)
    // Answered by the server: the next try is a new request.
    if (out.code !== 'error') key.current = null
    if (isSlotRefusal(out.message)) void fetchSlots()
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] leading-5 text-ink-secondary">{config.line}</p>

      {load.phase === 'loading' && (
        <div className="flex justify-center py-6"><Spinner size="md" /></div>
      )}

      {load.phase === 'refused' && (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-[15px] leading-5 text-error-strong">{load.message}</p>
          <Button variant="outline" size="sm" onClick={() => void fetchSlots()}>Reintentar</Button>
        </div>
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
            {cells.map((c) => (c.slot ? (
              <button
                key={c.slot.token}
                type="button"
                aria-pressed={slot?.token === c.slot.token}
                onClick={() => { setSlot(c.slot); setError(null) }}
                className={`${CHIP} w-full px-1 ${slot?.token === c.slot.token ? CHIP_ON : CHIP_IDLE}`}
              >
                {timeOf(c.local)}
              </button>
            ) : (
              <span key={`taken-${c.local}`} aria-label={`${timeOf(c.local)}, ocupado`} className={`${CHIP_TAKEN} w-full px-1`}>
                {timeOf(c.local)}
              </span>
            )))}
          </div>
          {config.askName && (
            <TextField
              label="Nombre (opcional)"
              placeholder="Cómo se llama"
              autoComplete="off"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {config.note}
          {error && <p role="alert" className="text-[15px] leading-5 text-error-strong">{error}</p>}
          <Button variant={config.buttonVariant ?? 'publish'} className="w-full" disabled={!slot} isLoading={busy} onClick={() => void go()}>
            {config.buttonLabel(slot?.local ?? null, now)}
          </Button>
        </>
      )}
    </div>
  )
}
