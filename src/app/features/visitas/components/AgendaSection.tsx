// ASI-02 — the agenda at the top of Visitas on oqupa.com (platform spec 04
// §3.8, the app's ASI-01 agenda): one week from `visit.agenda`, never before
// this one; the visit drawer; a move through the shared slot sheet; a cancel;
// the notice left ready and ENVIAR POR WHATSAPP; "Moviendo · esperando a…".
//
// Read on open, on window focus or a return to the tab, on a week change and
// after any change made here (or a booking in Contactos) — never on a timer
// (visit.agenda allows 20 in a burst, then one every 6 s). An older answer
// never replaces a newer one. Switch `visits` off → the server answers
// not_available and this section draws nothing: the LEAD-07 page.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Settings } from 'lucide-react'
import { Button, PageSkeleton, useToast } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import SlotSheet, { type SlotSheetConfig } from '@/app/features/contactos/components/SlotSheet'
import { confirmHandover, getAgenda, moveVisit, noticeMessage, offerMoveSlots, reminderMessage, type Agenda, type AgendaVisit } from '../visitasService'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { cancelledKeepUntil, clearNotice, movingVisit, readNotices, saveNotice, type Notices } from '../visitNotices'
import { openWhatsApp } from '../whatsapp'
import {
  COPY, addDays, buyer, cancelledPendingToast, dayKeyOfIso, limaDayStart, listingTitle, mondayOf, moveButton, moveTitle,
  movedToast, todayKey, weekRangeLabel, weekSummary,
} from '../visitasWords'
import WeekAgenda, { type WeekItem } from './WeekAgenda'
import VisitDrawer from './VisitDrawer'
import CancelVisitSheet from './CancelVisitSheet'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { NEGOCIO_FREE_SWITCH } from '@/app/features/negocioFree/negocioFreeWords'
import VisitasEmpty from '@/app/features/negocioFree/components/VisitasEmpty'

/** The server's horizon for a read: today + 60 days. */
const HORIZON_DAYS = 60

export interface AgendaHandle { refresh: () => void }

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'not_available' }
  | { kind: 'ready'; monday: string; agenda: Agenda }

/** The ISO instant of a Lima wall time ('YYYY-MM-DD HH:MM'). */
const isoOfLocal = (local: string): string =>
  new Date(limaDayStart(local.slice(0, 10)) + (Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16))) * 60_000).toISOString()

interface AgendaSectionProps {
  uid: string
  desktop: boolean
  /** COV-02: the visit drawer as drawn (webConceptAlign). */
  drawn?: boolean
  /** COV-02: told whether the server offers the agenda (false = `visits` off: Contactos alone). */
  onAvailable?: (on: boolean) => void
}

const AgendaSection = forwardRef<AgendaHandle, AgendaSectionProps>(function AgendaSection({ uid, desktop, drawn = false, onAvailable }, ref) {
  const toast = useToast()
  const now = new Date()
  const today = todayKey(now)
  const thisMonday = mondayOf(today)
  const [monday, setMonday] = useState(thisMonday)
  const [day, setDay] = useState(today)
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [notices, setNotices] = useState<Notices>(() => readNotices(uid, now))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [moveConfig, setMoveConfig] = useState<SlotSheetConfig | null>(null)
  const [cancelling, setCancelling] = useState<AgendaVisit | null>(null)
  const [confirming, setConfirming] = useState(false)
  // The last visit the drawer showed, kept while a new week loads after a move.
  const lastShown = useRef<AgendaVisit | null>(null)
  const seq = useRef(0)
  const mondayRef = useRef(monday)
  mondayRef.current = monday

  const reloadNotices = useCallback(() => setNotices(readNotices(uid, new Date())), [uid])

  const load = useCallback(async (week: string, quiet: boolean) => {
    const mine = ++seq.current
    if (!quiet) setView({ kind: 'loading' })
    const out = await getAgenda(uid, week)
    if (mine !== seq.current) return // an older answer never replaces a newer one
    if (out.ok) setView({ kind: 'ready', monday: week, agenda: out.agenda })
    else if (out.code === 'not_available') setView({ kind: 'not_available' })
    else if (!quiet) setView({ kind: 'error', message: out.message })
    reloadNotices()
  }, [uid, reloadNotices])

  useEffect(() => { void load(monday, false) }, [load, monday])
  const availableRef = useRef(onAvailable)
  availableRef.current = onAvailable
  useEffect(() => {
    if (view.kind === 'not_available') availableRef.current?.(false)
    // A failed read still means the agenda exists: the tabs stay, so Contactos is reachable.
    else if (view.kind === 'ready' || view.kind === 'error') availableRef.current?.(true)
  }, [view.kind])
  useEffect(() => {
    const onFocus = () => void load(mondayRef.current, true)
    const onVisible = () => { if (document.visibilityState === 'visible') void load(mondayRef.current, true) }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])
  // An explicit refresh (a visit was just booked from Contactos) also looks ahead again.
  const [asked, setAsked] = useState(0)
  useImperativeHandle(ref, () => ({ refresh: () => { setAsked((n) => n + 1); void load(mondayRef.current, true) } }), [load])

  const goWeek = (week: string) => {
    setMonday(week)
    setDay(week === thisMonday ? today : week)
  }

  const agenda = view.kind === 'ready' ? view.agenda : null
  const items = useMemo<WeekItem[]>(() => {
    if (!agenda || view.kind !== 'ready') return []
    // A visit cancelled here stays struck through even before the server's
    // answer drops it from the agenda.
    const cancelledHere = (v: AgendaVisit) => {
      const n = notices[v.visitId]
      return !!n && n.kind === 'cancelled' && n.version > v.version
    }
    const booked: WeekItem[] = agenda.visits.filter((v) => !cancelledHere(v)).map((v) => ({
      visit: v,
      kind: movingVisit(notices, v) ? 'moving' : v.handover?.state === 'unconfirmed' && Date.parse(v.start) > Date.now() ? 'unconfirmed' : v.bookedVia === 'asistente' ? 'asistente' : v.bookedVia === 'admin' ? 'admin' : 'mine',
    }))
    const ids = new Set(agenda.visits.filter((v) => !cancelledHere(v)).map((v) => v.visitId))
    const weekEnd = addDays(view.monday, 7)
    const cancelled: WeekItem[] = Object.values(notices)
      .filter((n) => n.kind === 'cancelled' && n.visit && !ids.has(n.visitId))
      .filter((n) => { const k = dayKeyOfIso(n.visit!.start); return k >= view.monday && k < weekEnd })
      .map((n) => ({ visit: n.visit!, kind: 'cancelled' as const }))
    return [...cancelled, ...booked]
  }, [agenda, notices, view])

  // PRO-14 (F50 w-visitas-empty, switch webNegocioFree): this week empty and
  // the next two weeks too (one more read, the most visit.agenda gives) — none
  // yet. The answer stays while a refresh is out, so the card never flickers.
  const freeOn = useCapabilitySwitchState(NEGOCIO_FREE_SWITCH) === true
  // One look two weeks ahead per person and day — not again on every quiet refresh.
  const [ahead, setAhead] = useState<{ at: string; is: 'none' | 'some' } | null>(null)
  const aheadAt = `${uid}|${today}|${asked}`
  const emptyWeek = freeOn && view.kind === 'ready' && view.monday === thisMonday && items.length === 0
  useEffect(() => {
    if (!emptyWeek || ahead?.at === aheadAt) return
    let live = true
    // A failed read is "some": the week as before, never a wrong «Aún no tienes visitas».
    getAgenda(uid, today, 14)
      .then((out) => { if (live) setAhead({ at: aheadAt, is: out.ok && out.agenda.visits.length === 0 ? 'none' : 'some' }) })
      .catch(() => { if (live) setAhead({ at: aheadAt, is: 'some' }) })
    return () => { live = false }
  }, [emptyWeek, ahead, aheadAt, uid, today])
  const aheadNow = ahead?.at === aheadAt ? ahead.is : 'unknown'

  // The visit in the drawer: from the agenda, else a cancelled one kept here.
  const found = selectedId ? items.find((i) => i.visit.visitId === selectedId) : undefined
  if (found) lastShown.current = found.visit
  const drawerVisit = selectedId ? (found?.visit ?? (view.kind === 'loading' ? lastShown.current : null)) : null
  const drawerCancelled = found?.kind === 'cancelled'
  useEffect(() => {
    // Gone from the agenda (moved or cancelled elsewhere): close.
    if (selectedId && view.kind === 'ready' && !found) setSelectedId(null)
  }, [selectedId, view.kind, found])

  const openMove = (v: AgendaVisit) => {
    const version = { value: v.version }
    setMoveConfig({
      id: `${v.visitId}:${v.version}`,
      title: moveTitle(v),
      line: `${buyer(v)} · ${listingTitle(v)}`,
      // The sheet offers 14 days; the week on screen only knows its own
      // visits. One read of those 14 days, with the slots, crosses out every
      // taken time (a failed read only loses the crossing-out).
      loadSlots: async () => {
        const [slots, wide] = await Promise.all([offerMoveSlots(v), getAgenda(uid, todayKey(new Date()), 14)])
        if (!slots.ok) return slots
        return { ...slots, taken: wide.ok ? wide.agenda.visits.map((x) => x.local) : [] }
      },
      commit: async (slot, _typed, idempotencyKey) => {
        const out = await moveVisit({ visit: v, slotToken: slot.token, idempotencyKey })
        if (out.ok) version.value = out.version
        return out.ok ? { ok: true } : out
      },
      buttonLabel: moveButton,
      buttonVariant: 'main',
      taken: (agenda?.visits ?? []).map((x) => x.local),
      note: (
        <p className="flex items-start gap-2 text-[15px] leading-5 text-ink-secondary">
          <span className="mt-px text-secondary"><WhatsAppGlyph size={18} /></span>{COPY.moveNote}
        </p>
      ),
    })
    // Remembered once moved: the notice waits until he sends it.
    onMovedRef.current = (local: string) => {
      saveNotice(uid, { visitId: v.visitId, kind: 'moved', state: 'pending', version: version.value, keepUntil: isoOfLocal(local) })
      reloadNotices()
      // The visit at its new time at once, from the move's own answer: the drawer's heading must never contradict
      // the notice under it, even when the read that follows is slow or refused (rate limit).
      const start = isoOfLocal(local)
      const moved: AgendaVisit = {
        ...v, version: version.value, local, start,
        end: new Date(Date.parse(start) + (Date.parse(v.end) - Date.parse(v.start))).toISOString(),
      }
      lastShown.current = moved
      setView((cur) => cur.kind === 'ready' && dayKeyOfIso(start) >= cur.monday && dayKeyOfIso(start) < addDays(cur.monday, 7)
        ? { ...cur, agenda: { ...cur.agenda, visits: cur.agenda.visits.map((x) => (x.visitId === v.visitId ? moved : x)) } }
        : cur)
    }
  }
  const onMovedRef = useRef<(local: string) => void>(() => {})

  const onMoved = (local: string) => {
    onMovedRef.current(local)
    setMoveConfig(null)
    toast.show({ kind: 'done', message: movedToast(local, new Date()) })
    const week = mondayOf(local.slice(0, 10))
    setDay(local.slice(0, 10))
    if (week !== mondayRef.current) setMonday(week)
    else void load(week, true)
  }

  const onCancelled = (v: AgendaVisit, version: number, notify: boolean) => {
    setCancelling(null)
    saveNotice(uid, { visitId: v.visitId, kind: 'cancelled', state: 'pending', notify, version, keepUntil: cancelledKeepUntil(v), visit: { ...v, version } })
    reloadNotices()
    toast.show({ kind: 'done', message: notify ? cancelledPendingToast(v) : COPY.cancelledToast })
    void load(mondayRef.current, true)
  }

  const sendNotice = async (v: AgendaVisit, cancelled: boolean) => {
    const kind = cancelled ? 'cancelled' : 'moved'
    const out = await openWhatsApp(() => noticeMessage(v, kind))
    if (!out.ok) {
      toast.show({ kind: 'error', message: out.message })
      return
    }
    const n = readNotices(uid, new Date())[v.visitId]
    if (n) saveNotice(uid, { ...n, state: 'sent', sentAt: new Date().toISOString() })
    reloadNotices()
  }

  // LEAD-06: his yes to a visit handed over to him; one key per tap.
  const confirm = async (v: AgendaVisit) => {
    if (confirming) return
    setConfirming(true)
    const out = await confirmHandover({ visit: v, idempotencyKey: newIdempotencyKey() })
    setConfirming(false)
    if (!out.ok) {
      toast.show({ kind: 'error', message: out.message })
      void load(mondayRef.current, true)
      return
    }
    toast.show({ kind: 'done', message: COPY.confirmedToast })
    void load(mondayRef.current, true)
  }

  const sendReminder = async (v: AgendaVisit) => {
    const out = await openWhatsApp(() => reminderMessage(v))
    if (!out.ok) toast.show({ kind: 'error', message: out.message })
  }

  if (view.kind === 'not_available') return null
  if (emptyWeek && aheadNow === 'none' && view.kind === 'ready') return <VisitasEmpty hours={view.agenda.hours} />
  // The first look ahead: a moment of grey, not an empty week that then turns into the card.
  if (emptyWeek && aheadNow === 'unknown') return <section aria-label="Tu semana" className="mb-10"><PageSkeleton rows={3} /></section>

  const lastWeek = mondayOf(addDays(today, HORIZON_DAYS))
  const drawerNotice = drawerVisit ? notices[drawerVisit.visitId] ?? null : null

  return (
    <section aria-label="Tu semana" className="mb-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" aria-label="Semana anterior" disabled={monday <= thisMonday} onClick={() => goWeek(addDays(monday, -7))}
            className={`flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted disabled:cursor-default disabled:text-ink-tertiary/50 disabled:hover:bg-white ${FOCUS_RING}`}>
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <button type="button" aria-label="Semana siguiente" disabled={monday >= lastWeek} onClick={() => goWeek(addDays(monday, 7))}
            className={`flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted disabled:cursor-default disabled:text-ink-tertiary/50 disabled:hover:bg-white ${FOCUS_RING}`}>
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
          <div className="ml-1 min-w-0">
            {view.kind === 'ready' && (
              <h2 className="font-sans text-[17px] font-medium leading-6 text-ink">{weekSummary(view.agenda.visits, view.monday, now)}</h2>
            )}
            <p className="text-[14px] leading-5 text-ink-secondary">{weekRangeLabel(monday)}</p>
          </div>
        </div>
        <Link to="/app/visitas/horario"
          className={`inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 font-sans text-[14px] font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft ${FOCUS_RING}`}>
          <Settings aria-hidden="true" className="size-4" strokeWidth={2.2} />{COPY.hoursButton}
        </Link>
      </div>

      {view.kind === 'loading' && <PageSkeleton rows={3} />}
      {view.kind === 'error' && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-[15px] leading-5 text-ink-secondary">{view.message}</p>
          <Button variant="outline" size="sm" onClick={() => void load(monday, false)}>Reintentar</Button>
        </div>
      )}
      {view.kind === 'ready' && (
        <>
          {!view.agenda.hours && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white px-4 py-3">
              <p className="text-[15px] leading-5 text-ink">{COPY.noHoursYet}</p>
              <Link to="/app/visitas/horario"
                className={`inline-flex h-10 items-center rounded-full bg-secondary px-4 font-sans text-[14px] font-bold uppercase tracking-[1px] text-white hover:bg-green-d ${FOCUS_RING}`}>
                {COPY.setHours}
              </Link>
            </div>
          )}
          <WeekAgenda
            monday={view.monday}
            items={items}
            hours={view.agenda.hours}
            now={now}
            desktop={desktop}
            day={day >= view.monday && day < addDays(view.monday, 7) ? day : view.monday}
            onDay={setDay}
            selectedId={selectedId}
            onOpen={setSelectedId}
          />
          {view.agenda.truncated && <p className="mt-2 text-[14px] leading-5 text-ink-secondary">{COPY.truncated}</p>}
        </>
      )}

      <VisitDrawer
        visit={drawerVisit}
        cancelled={drawerCancelled}
        notice={drawerNotice}
        moving={!!drawerVisit && !drawerCancelled && movingVisit(notices, drawerVisit)}
        remindersOn={agenda?.remindersOn ?? false}
        now={now}
        onClose={() => setSelectedId(null)}
        onMove={() => drawerVisit && openMove(drawerVisit)}
        onCancel={() => drawerVisit && setCancelling(drawerVisit)}
        onSendNotice={() => drawerVisit && void sendNotice(drawerVisit, drawerCancelled)}
        onAnswered={() => { if (drawerVisit) { clearNotice(uid, drawerVisit.visitId); reloadNotices() } }}
        onSendReminder={() => drawerVisit && void sendReminder(drawerVisit)}
        onConfirm={() => drawerVisit && void confirm(drawerVisit)}
        confirming={confirming}
        drawn={drawn}
      />
      <SlotSheet config={moveConfig} onClose={() => setMoveConfig(null)} onDone={onMoved} />
      <CancelVisitSheet visit={cancelling} now={now} onClose={() => setCancelling(null)} onCancelled={onCancelled} />
    </section>
  )
})

export default AgendaSection
