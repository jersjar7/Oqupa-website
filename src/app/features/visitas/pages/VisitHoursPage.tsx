// ASI-02 — Horario de visitas on oqupa.com (/app/visitas/horario; boards
// w-ai-setup3, w-ai-setup3-pick). "¿Cuándo puedes mostrar casas?": a row per
// day with its switch, its ranges as pills ("16:00–19:00"), "+ Agregar", and
// a picker under a pill (Desde / Hasta on the half hour, "Quitar este
// horario", LISTO). Copiar de lunes a viernes (with Deshacer) as in the app.
// Nothing is sent until GUARDAR (visitHours.set at the version read: 30-minute
// visits back to back, ASI-01 decision 1); a stale save reloads the hours;
// leaving with changes asks first. The hours are read with `visit.agenda`
// (one day), the only read of them; its not_available (the `visits` switch
// off) sends the person back to Visitas.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { BackLink, Button, DialogActions, Modal, PageSkeleton, Switch, ToastProvider, useToast } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { LEADS_SWITCH } from '@/app/features/contactos/leadsSwitch'
import { AGENDA_ERROR, getAgenda, saveHours, type DayKey, type HoursRange } from '../visitasService'
import {
  DAY_KEYS, DAY_NAMES, FROM_OPTIONS, MAX_RANGES, addRangeTo, copyMondayToWeekdays, emptyWeek, hoursLabel, rangeLabel,
  sameWeek, toOptions, toWeekly, tooManyRanges, weekFromHours, type WeekRanges,
} from '../hoursRanges'
import { COPY, todayKey } from '../visitasWords'

const PAGE = 'w-full max-w-3xl px-4 py-8 sm:px-6'

export default function VisitHoursPage() {
  const on = useCapabilitySwitchState(LEADS_SWITCH)
  useSetPageMeta({ title: COPY.hoursTitle })
  if (on === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  if (!on) return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <HoursEditor />
    </ToastProvider>
  )
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'not_available' } | { kind: 'ready' }

/**
 * ASI-11: the same editor as step 3 of la asistente's set-up. No back link;
 * the step's header over it, and ATRÁS / «Ahora no» / SIGUIENTE under it.
 * SIGUIENTE saves first when something changed (the same visitHours.set).
 */
export interface HoursSetupStep {
  header: ReactNode
  /** The words under the title (the set-up's own, as the app's step). */
  help: string
  onBack: () => void
  onSkip: () => void
  onNext: () => void
  labels: { back: string; skip: string; next: string }
  /** False on the set-up's first step: nothing to go back to. */
  showBack?: boolean
}

const SELECT = `h-11 w-full cursor-pointer rounded-chip border border-border bg-white px-3 font-sans text-base text-ink ${FOCUS_RING}`

export function HoursEditor({ setup }: { setup?: HoursSetupStep } = {}) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const navigate = useNavigate()
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [saved, setSaved] = useState<WeekRanges>(emptyWeek())
  const [week, setWeek] = useState<WeekRanges>(emptyWeek())
  const [version, setVersion] = useState(0)
  const [picking, setPicking] = useState<{ day: DayKey; index: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  // A day switched off remembers its ranges, so switching it on gives them back.
  const offMemory = useRef<Partial<Record<DayKey, HoursRange[]>>>({})
  const key = useRef<{ for: string; value: string } | null>(null)
  const dirty = !sameWeek(week, saved)

  const read = useCallback(async () => {
    if (!uid) return
    const out = await getAgenda(uid, todayKey(new Date()), 1)
    if (!out.ok) {
      setLoad(out.code === 'not_available' ? { kind: 'not_available' } : { kind: 'error', message: out.message })
      return false
    }
    const w = weekFromHours(out.agenda.hours)
    setSaved(w)
    setWeek(w)
    setVersion(out.agenda.hours?.version ?? 0)
    setPicking(null)
    offMemory.current = {}
    setLoad({ kind: 'ready' })
    return true
  }, [uid])
  useEffect(() => { void read() }, [read])

  // Closing or reloading the tab with changes: the browser asks.
  useEffect(() => {
    if (!dirty) return
    const onBefore = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [dirty])

  if (load.kind === 'not_available' && !setup) return <Navigate to="/app/visitas" replace />

  const setDay = (d: DayKey, ranges: HoursRange[]) => { setWeek((w) => ({ ...w, [d]: ranges })); setError(null) }

  const toggleDay = (d: DayKey, next: boolean) => {
    setPicking(null)
    if (!next) {
      offMemory.current[d] = week[d]
      setDay(d, [])
    } else {
      const back = offMemory.current[d]
      setDay(d, back && back.length ? back : addRangeTo([]) ?? [])
    }
  }

  const add = (d: DayKey) => {
    const next = addRangeTo(week[d])
    if (!next) return
    setDay(d, next)
  }

  const copy = () => {
    const before = week
    setPicking(null)
    setWeek(copyMondayToWeekdays(week))
    toast.show({ kind: 'done', message: COPY.copiedToast, action: { label: COPY.undo, onClick: () => setWeek(before) } })
  }

  const save = async (): Promise<boolean> => {
    if (!uid || saving) return false
    const tooMany = tooManyRanges(week)
    if (tooMany) {
      setError(tooMany)
      return false
    }
    const weekly = toWeekly(week)
    const what = `${version}:${JSON.stringify(weekly)}`
    if (key.current?.for !== what) key.current = { for: what, value: newIdempotencyKey() }
    setSaving(true)
    setError(null)
    const out = await saveHours({ uid, weekly, expectedVersion: version, idempotencyKey: key.current.value })
    setSaving(false)
    if (out.ok) {
      key.current = null
      setVersion(out.version)
      setSaved(weekly)
      setWeek(weekly)
      setPicking(null)
      if (!setup) toast.show({ kind: 'done', message: COPY.savedToast })
      return true
    }
    if (out.code !== 'error') key.current = null
    if (out.code === 'stale') {
      await read()
      setError(COPY.hoursStale)
      return false
    }
    setError(out.message)
    return false
  }

  const leave = () => (setup ? setup.onBack() : navigate('/app/visitas'))
  const back = () => {
    if (dirty) setLeaving(true)
    else leave()
  }
  const hasAny = DAY_KEYS.some((d) => week[d].length > 0)
  const next = async () => {
    if (!setup) return
    if (dirty && !(await save())) return
    setup.onNext()
  }

  return (
    <div className={setup ? '' : PAGE}>
      {setup ? setup.header : <BackLink onClick={back}>Visitas</BackLink>}
      {load.kind === 'loading' && <div className="mt-6"><PageSkeleton rows={4} /></div>}
      {(load.kind === 'error' || load.kind === 'not_available') && (
        <div className="mt-6 flex flex-col items-start gap-3">
          <p className="text-[15px] leading-5 text-ink-secondary">{load.kind === 'error' ? load.message : AGENDA_ERROR}</p>
          <Button variant="outline" size="sm" onClick={() => { setLoad({ kind: 'loading' }); void read() }}>Reintentar</Button>
          {/* In set-up a failed read never traps him: he can go back, or on without hours. */}
          {setup && (
            <div className="mt-4 flex w-full flex-col-reverse gap-2 sm:flex-row">
              {setup.showBack !== false && <Button variant="ghost" className="w-full sm:w-auto" onClick={setup.onBack}>{setup.labels.back}</Button>}
              <Button variant="ghost" className="w-full sm:w-auto" onClick={setup.onSkip}>{setup.labels.skip}</Button>
            </div>
          )}
        </div>
      )}
      {load.kind === 'ready' && (
        <>
          <h2 className="mt-5 font-serif text-[28px] font-normal leading-9 text-ink sm:text-[34px] sm:leading-[42px]">{COPY.hoursQuestion}</h2>
          <p className="mt-1 text-base leading-6 text-ink-secondary">{setup ? setup.help : COPY.hoursHelp}</p>

          {/* Over the card, not inside Lunes' row: there it wrapped and made the row taller. */}
          <div className="mt-5 flex min-h-10 justify-end">
            {week.mon.length > 0 && (
              <button type="button" onClick={copy}
                className={`-mr-3 inline-flex h-10 cursor-pointer items-center rounded-full px-3 font-sans text-[15px] font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}>
                {COPY.copyWeekdays}
              </button>
            )}
          </div>
          <div className="mt-1 rounded-card border border-border bg-white px-3 py-1 shadow-card sm:px-5">
            {DAY_KEYS.map((d) => {
              const ranges = week[d]
              const open = ranges.length > 0
              return (
                <div key={d} role="group" aria-label={DAY_NAMES[d]} className="relative flex flex-col gap-2 border-b border-border py-3 last:border-b-0 sm:flex-row sm:items-start sm:gap-4">
                  <div className="flex items-center justify-between sm:h-10 sm:w-[168px] sm:shrink-0">
                    <div className="-ml-2.5"><Switch label={DAY_NAMES[d]} checked={open} onChange={(next) => toggleDay(d, next)} /></div>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    {!open && <span className="text-[15px] leading-5 text-ink-secondary">{COPY.noVisitsDay}</span>}
                    {ranges.map((r, i) => (
                      <div key={i} className="relative">
                        <button
                          type="button"
                          aria-expanded={picking?.day === d && picking.index === i}
                          onClick={() => setPicking(picking?.day === d && picking.index === i ? null : { day: d, index: i })}
                          className={`inline-flex h-10 cursor-pointer items-center rounded-full bg-white px-4 font-sans text-[15px] font-medium tabular-nums text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted aria-expanded:inset-ring-[1.5px] aria-expanded:inset-ring-secondary ${FOCUS_RING}`}
                        >
                          {rangeLabel(r)}
                        </button>
                      </div>
                    ))}
                    {/* The picker opens under the day's pills, the row's full width: never off the screen. */}
                    {picking?.day === d && ranges[picking.index] && (
                      <RangePicker
                        range={ranges[picking.index]!}
                        onChange={(next) => setDay(d, ranges.map((x, j) => (j === picking.index ? next : x)))}
                        onRemove={() => { const at = picking.index; setPicking(null); setDay(d, ranges.filter((_, j) => j !== at)) }}
                        onDone={() => setPicking(null)}
                      />
                    )}
                    {open && ranges.length < MAX_RANGES && addRangeTo(ranges) && (
                      <button type="button" aria-label={COPY.add} onClick={() => add(d)}
                        className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 font-sans text-[15px] font-medium text-secondary hover:bg-green-soft ${FOCUS_RING}`}>
                        <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />{COPY.add}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {error && <p role="alert" className="mt-4 text-[15px] leading-5 text-error-strong">{error}</p>}
          {/* Pinned to the bottom of the screen, as the app's: GUARDAR stays in sight while a long week is edited. */}
          {setup ? (
            // The set-up's footer, as its other steps': ATRÁS, then the main button beside it. Pinned only on a
            // computer: on a phone the page's tab bar sits below, and the steps' buttons follow the content.
            <div className="z-20 mt-8 flex flex-col-reverse gap-2 sm:sticky sm:bottom-0 sm:-mx-6 sm:flex-row sm:items-center sm:gap-3 sm:bg-cream/95 sm:px-6 sm:py-3 sm:backdrop-blur-sm">
              {setup.showBack !== false && <Button variant="ghost" className="w-full sm:w-auto" onClick={back}>{setup.labels.back}</Button>}
              {/* Only with nothing saved: «Ahora no» after removing saved hours would leave them on the server. */}
              {!hasAny && !DAY_KEYS.some((d) => saved[d].length > 0) && <Button variant="ghost" className="w-full sm:w-auto" onClick={setup.onSkip}>{setup.labels.skip}</Button>}
              <Button variant="main" className="w-full sm:w-auto sm:min-w-[220px]" disabled={!hasAny} isLoading={saving} onClick={() => void next()}>
                {setup.labels.next}
              </Button>
            </div>
          ) : (
            <div className="sticky bottom-0 z-20 -mx-4 mt-4 flex justify-end bg-cream/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6">
              <Button variant="main" className="w-full sm:w-[240px]" disabled={!dirty} isLoading={saving} onClick={() => void save()}>
                {COPY.save}
              </Button>
            </div>
          )}
        </>
      )}

      <Modal isOpen={leaving} onClose={() => setLeaving(false)} title={COPY.leaveTitle} placement="sheet">
        <p className="text-base text-ink-secondary">{COPY.leaveBody}</p>
        <DialogActions>
          <Button variant="outline" onClick={() => setLeaving(false)}>{COPY.stay}</Button>
          <Button variant="destructive" onClick={() => { setLeaving(false); leave() }}>{COPY.leave}</Button>
        </DialogActions>
      </Modal>
    </div>
  )
}

function RangePicker({ range, onChange, onRemove, onDone }: {
  range: HoursRange
  onChange: (r: HoursRange) => void
  onRemove: () => void
  onDone: () => void
}) {
  const ends = toOptions(range.from)
  return (
    <div
      role="group"
      aria-label={`Editar ${rangeLabel(range)}`}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone() } }}
      className="order-last basis-full rounded-2xl border border-border bg-white p-4 shadow-card sm:max-w-[380px]"
    >
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-1 block font-sans text-xs font-medium uppercase tracking-[0.6px] text-ink-secondary">{COPY.startsAt}</span>
          <select
            className={SELECT}
            value={range.from}
            onChange={(e) => {
              const from = e.target.value
              const options = toOptions(from)
              onChange({ from, to: options.includes(range.to) ? range.to : options[0]! })
            }}
          >
            {FROM_OPTIONS.map((t) => <option key={t} value={t}>{hoursLabel(t)}</option>)}
          </select>
        </label>
        <span aria-hidden="true" className="pb-2.5 text-ink-secondary">–</span>
        <label className="min-w-0 flex-1">
          <span className="mb-1 block font-sans text-xs font-medium uppercase tracking-[0.6px] text-ink-secondary">{COPY.endsAt}</span>
          <select className={SELECT} value={range.to} onChange={(e) => onChange({ ...range, to: e.target.value })}>
            {ends.map((t) => <option key={t} value={t}>{hoursLabel(t)}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onRemove}
          className={`inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2 font-sans text-[15px] font-medium text-error-strong hover:bg-red-soft ${FOCUS_RING}`}>
          <Trash2 aria-hidden="true" className="size-4" strokeWidth={2} />{COPY.removeRange}
        </button>
        <Button variant="main" size="sm" onClick={onDone}>{COPY.done}</Button>
      </div>
    </div>
  )
}
