// LEAD-07 — Visitas (/app/visitas). Since ASI-02 the week's agenda comes
// first (visit chips, the visit drawer, move, cancel, the notice left ready —
// features/visitas) and CONTACTOS under it: the people who asked for the
// signed-in person's contact on their listings, newest first, from the
// gateway's `lead.list`. With the server's `visits` switch off the agenda
// draws nothing and the page is LEAD-07's.
//
// Behind the `leads` server switch: while it is off there is no Visitas entry
// and this page sends the person to Mi panel. The server checks the same
// switch; if it says not_available the page shows nothing and does the same.
//
// Refresh rule (lead.list allows 20 in a burst, then one every 6 s): loaded on
// open, again when the window gets focus or the tab comes back, and after a
// booking. No timers.
//
// COV-02 (behind `webConceptAlign`, concept w-contactos F30 and
// w-contactos-slot F31; the app's COV-01): two tabs at the top, Agenda and
// Contactos — Contactos alone when the server has the agenda off; Contactos
// as a table with the person's initial; Agendar visita with a green button
// and his taken times crossed out. The agenda stays mounted under its tab, so
// a booking still refreshes it.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { Button, PageSkeleton, ToastProvider, useToast } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import { useIsDesktop, useMediaQuery } from '@/hooks/useMediaQuery'
import { LEADS_SWITCH } from '../leadsSwitch'
import { listContacts, type Contact } from '../contactosService'
import { EMPTY_LINE, bookedMessage } from '../contactosWords'
import ContactRow from '../components/ContactRow'
import BookVisitModal from '../components/BookVisitModal'
import AgendaSection, { type AgendaHandle } from '@/app/features/visitas/components/AgendaSection'
import { SegmentedControl } from '@/app/components/ui'
import { useConceptAlign } from '@/lib/conceptAlign'
import { COPY } from '@/app/features/visitas/visitasWords'
import ContactsTable from '../components/ContactsTable'

// Left-aligned under the shell's title (as Mis propiedades), not centred: on a
// computer a centred column sat ~260 px right of "Visitas". The week needs
// the room; Contactos keeps its column.
const PAGE = 'w-full max-w-[1200px] px-4 py-8 sm:px-6'
const COLUMN = 'max-w-3xl'
const WEEK_GRID_QUERY = '(min-width: 1100px)'

export default function VisitasPage() {
  const on = useCapabilitySwitchState(LEADS_SWITCH)
  useSetPageMeta({ title: 'Visitas' })

  if (on === 'loading') {
    return (
      <div className={PAGE}>
        <PageSkeleton rows={3} />
      </div>
    )
  }
  if (!on) return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <VisitasBody />
    </ToastProvider>
  )
}

function VisitasBody() {
  const drawn = useConceptAlign()
  return drawn ? <DrawnBody /> : <BuiltBody />
}

type Tab = 'agenda' | 'contactos'

/** COV-02: the two tabs (concept w-contactos). */
function DrawnBody() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const desktop = useMediaQuery(WEEK_GRID_QUERY)
  const agenda = useRef<AgendaHandle>(null)
  const [tab, setTab] = useState<Tab>('agenda')
  // null until the server says; false = the agenda is off (Contactos alone).
  const [agendaOn, setAgendaOn] = useState<boolean | null>(null)
  const shown: Tab = agendaOn === false ? 'contactos' : tab
  return (
    <div className={PAGE}>
      {/* Shown while the agenda loads too (the usual answer); gone only when the server has it off. */}
      {agendaOn !== false && (
        <div className="mb-5 flex justify-end">
          <SegmentedControl<Tab>
            label="Visitas"
            className="w-full sm:w-[320px]"
            value={tab}
            onChange={setTab}
            options={[{ value: 'agenda', label: COPY.tabAgenda }, { value: 'contactos', label: COPY.tabContactos }]}
          />
        </div>
      )}
      <div hidden={shown !== 'agenda'}>
        {uid && <AgendaSection ref={agenda} uid={uid} desktop={desktop} drawn onAvailable={setAgendaOn} />}
      </div>
      {/* Mounted once, hidden behind its tab: no new read (lead.list is rate-limited) on every switch. */}
      <div hidden={shown !== 'contactos'}>
        <ContactosSection agenda={agenda} drawn />
      </div>
    </div>
  )
}

function BuiltBody() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  // Seven columns need a computer's width; below it (a tablet beside the
  // sidebar too) the week is the phone's day strip, never cut-off chips.
  const desktop = useMediaQuery(WEEK_GRID_QUERY)
  const agenda = useRef<AgendaHandle>(null)
  return (
    <div className={PAGE}>
      {uid && <AgendaSection ref={agenda} uid={uid} desktop={desktop} />}
      <div className={COLUMN}>
        <ContactosSection agenda={agenda} />
      </div>
    </div>
  )
}

// Above the phone's bottom tabs (56 px + the home line).
const TOAST_LIFT_PX = 64

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'not_available' }
  | { kind: 'ready'; contacts: Contact[] }

function ContactosSection({ agenda, drawn = false }: { agenda: RefObject<AgendaHandle | null>; drawn?: boolean }) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const toast = useToast()
  useToastLift(useIsDesktop() ? 0 : TOAST_LIFT_PX)
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [booking, setBooking] = useState<Contact | null>(null)
  const inFlight = useRef(false)
  // A refresh asked for while one is out (a booking during a focus refresh):
  // one more read when it comes back, so the list is never older than the booking.
  const again = useRef(false)
  const shown = useRef(false)

  /** `quiet`: a refresh with rows on screen — a failure keeps them. */
  const load = useCallback(async (quiet: boolean) => {
    if (!uid) return
    if (inFlight.current) {
      again.current = true
      return
    }
    inFlight.current = true
    if (!quiet) setView({ kind: 'loading' })
    const out = await listContacts(uid)
    inFlight.current = false
    if (out.ok) {
      shown.current = true
      setView({ kind: 'ready', contacts: out.contacts })
    } else if (out.code === 'not_available') {
      setView({ kind: 'not_available' })
    } else if (!(quiet && shown.current)) {
      setView({ kind: 'error', message: out.message })
    }
    if (again.current) {
      again.current = false
      void loadRef.current(true)
    }
  }, [uid])
  const loadRef = useRef(load)
  loadRef.current = load

  useEffect(() => {
    void load(false)
    const onFocus = () => void load(true)
    const onVisible = () => { if (document.visibilityState === 'visible') void load(true) }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  const onBooked = useCallback((local: string) => {
    setBooking(null)
    toast.show({ kind: 'done', message: bookedMessage(local) })
    void load(true)
    // The new visit shows on the week too.
    agenda.current?.refresh()
  }, [toast, load, agenda])

  if (view.kind === 'not_available') return <Navigate to="/app" replace />

  const now = new Date()
  return (
    <section aria-labelledby="contactos-label">
      <h2 id="contactos-label" className={drawn ? 'sr-only' : 'mb-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'}>
        Contactos
      </h2>
      {view.kind === 'loading' ? (
        <PageSkeleton rows={3} />
      ) : view.kind === 'error' ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-[15px] leading-5 text-ink-secondary">{view.message}</p>
          <Button variant="outline" size="sm" onClick={() => void load(false)}>
            Reintentar
          </Button>
        </div>
      ) : view.contacts.length === 0 ? (
        <p className="text-[15px] leading-5 text-ink-secondary">{EMPTY_LINE}</p>
      ) : drawn ? (
        <ContactsTable contacts={view.contacts} now={now} onBook={setBooking} />
      ) : (
        <ul aria-label="Contactos" className="flex flex-col gap-3">
          {view.contacts.map((c) => (
            <ContactRow key={c.leadId} contact={c} now={now} onBook={setBooking} />
          ))}
        </ul>
      )}
      <BookVisitModal contact={booking} onClose={() => setBooking(null)} onBooked={onBooked} drawn={drawn} uid={uid} />
    </section>
  )
}
