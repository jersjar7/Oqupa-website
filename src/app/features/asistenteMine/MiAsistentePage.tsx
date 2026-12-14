// ASI-12 — Mi asistente on oqupa.com (boards w-ai-mine, w-ai-cap-700,
// w-ai-cap-900, w-ai-cap-paused, b-ai-capw, w-ai-cal-off): her state and the
// one action (Pausar / Reanudar), «Llevas N de 950 mensajes este mes» with the
// same numbers as the app's Hoy (ASI-06: the larger of his Lima and UTC
// months), Cómo te ayudo with the phone's rows, his connections, and
// «Calendario desconectado» when Google's access was revoked (she keeps
// answering and offers no visits). Behind the `asistente` server switch, for
// asesores; the server checks her plan. Nothing new on the server.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CalendarX, Sparkles } from 'lucide-react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useAuthStore } from '@/stores/authStore'
import { Banner, Button, EmptyState, PageSkeleton, ToastProvider, useToast } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { ASISTENTE_SWITCH } from '@/app/features/asistenteReportes/reportesWords'
import { isGone, LOAD_ERROR, readSettings, saveSettings, type AsistenteSettings, type QuietHours } from '@/app/features/asistenteSetup/setupService'
import { CALENDAR_UNAVAILABLE, WHATSAPP_UNAVAILABLE, type CalendarLink, type WhatsappLink } from '@/app/features/asistenteSetup/setupProgress'
import { loadStatus } from '@/app/features/whatsapp/whatsappService'
import { readCalendarStatus, startCalendarConnect } from '@/app/features/calendar/calendarService'
import { MINE_RETURN, rememberCalendarReturn } from '@/app/features/calendar/calendarReturnTo'
import type { CalendarOutcome } from '@/app/features/calendar/CalendarReturnPage'
import { getAgenda } from '@/app/features/visitas/visitasService'
import { weekFromHours } from '@/app/features/visitas/hoursRanges'
import { todayKey } from '@/app/features/visitas/visitasWords'
import { pauseAsistente, readUsage, resumeAsistente } from './mineService'
import {
  COPY, QUIET_CHOICES, REPORT_CHOICES, TEAM_STOP, hoursLine, introduceLabel, pauseUntil, quietLine, reportChoice, statusLine, statusOf, statusTitle,
  type PauseChoice, type Usage,
} from './mineWords'
import StatusCard from './components/StatusCard'
import CounterCard from './components/CounterCard'
import HelpCard, { type HelpRow } from './components/HelpCard'
import ConnectionsCard from './components/ConnectionsCard'
import AsistenteTabs, { TABS_TITLE } from './components/AsistenteTabs'
import { ChoiceDialog, PauseDialog, type Option } from './components/Dialogs'

const PAGE = 'w-full max-w-[1120px] px-4 py-6 sm:px-6'

export default function MiAsistentePage() {
  const on = useCapabilitySwitchState(ASISTENTE_SWITCH)
  const asesor = useAuthStore((s) => !!s.user?.isVerifiedRealtor)
  if (on === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (!on || !asesor) return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <Mine />
    </ToastProvider>
  )
}

interface Links {
  usage: Usage | null
  whatsapp: WhatsappLink
  calendar: CalendarLink
  /** «Lun · Sáb»; null when the agenda is not offered to him. */
  hours: string | null
}

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'gone' }
  | { kind: 'notSetUp' }
  | { kind: 'ready' }

async function readWhatsapp(): Promise<WhatsappLink> {
  const s = await loadStatus()
  if (!s) return WHATSAPP_UNAVAILABLE
  const connected = s.state === 'connected' || s.state === 'pending'
  return { available: s.available, connected, phoneDisplay: connected ? s.phoneDisplay : null }
}

async function readCalendar(uid: string): Promise<CalendarLink> {
  const out = await readCalendarStatus(uid)
  if (!out.ok) return CALENDAR_UNAVAILABLE
  const s = out.status
  // Shown when it can be connected, or one is (as the set-up, §16.8).
  if (s.state === 'not_connected' && !s.canConnect) return CALENDAR_UNAVAILABLE
  return { state: s.state, email: s.email }
}

async function readHours(uid: string): Promise<string | null> {
  try {
    const out = await getAgenda(uid, todayKey(new Date()), 1)
    if (out.ok) return hoursLine(weekFromHours(out.agenda.hours))
    return out.code === 'not_available' ? null : COPY.seeHours
  } catch {
    return COPY.seeHours
  }
}

const OUTCOME: Record<string, { kind: 'done' | 'error'; message: string }> = {
  'conectado': { kind: 'done', message: 'Google Calendar conectado.' },
  'falta-permiso': { kind: 'error', message: 'Falta un permiso. Vuelve a Google y marca las dos casillas.' },
  'cancelado': { kind: 'error', message: 'No se conectó Google Calendar.' },
}

function Mine() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [settings, setSettings] = useState<AsistenteSettings | null>(null)
  const [links, setLinks] = useState<Links>({ usage: null, whatsapp: WHATSAPP_UNAVAILABLE, calendar: CALENDAR_UNAVAILABLE, hours: null })
  const [busy, setBusyState] = useState(false)
  // One change at a time: a ref, so two quick taps in the same render cannot both pass (hostile review r1).
  const busyRef = useRef(false)
  const claim = () => { if (busyRef.current) return false; busyRef.current = true; setBusyState(true); return true }
  const release = () => { busyRef.current = false; setBusyState(false) }
  const [pausing, setPausing] = useState(false)
  const [choosing, setChoosing] = useState<HelpRow | null>(null)
  const seq = useRef(0)
  useToastLift(useIsDesktop() ? 0 : 64)
  useSetPageMeta({ title: TABS_TITLE })

  /** `quiet`: read again behind what is on screen (no skeleton); a failure keeps it. */
  const read = useCallback(async (quiet = false) => {
    if (!uid) return
    const mine = ++seq.current
    if (!quiet) setLoad({ kind: 'loading' })
    try {
      const out = await readSettings(uid)
      if (mine !== seq.current) return
      if (!out.ok) {
        if (quiet && !isGone(out.code)) return
        setLoad(isGone(out.code) ? { kind: 'gone' } : { kind: 'error', message: out.message })
        return
      }
      if (!out.settings.setupCompleted) {
        setLoad({ kind: 'notSetUp' })
        return
      }
      const [usage, whatsapp, calendar, hours] = await Promise.all([
        readUsage(uid, Date.now()),
        readWhatsapp().catch(() => WHATSAPP_UNAVAILABLE),
        readCalendar(uid).catch(() => CALENDAR_UNAVAILABLE),
        readHours(uid),
      ])
      if (mine !== seq.current) return
      setSettings(out.settings)
      setLinks({ usage, whatsapp, calendar, hours })
      setLoad({ kind: 'ready' })
    } catch {
      // Never a skeleton forever (hostile review r1).
      if (mine === seq.current && !quiet) setLoad({ kind: 'error', message: LOAD_ERROR })
    }
  }, [uid])
  useEffect(() => { void read() }, [read])

  // Back on the tab: read again quietly (a timed pause may have ended, the counter moved). A page
  // restored from the back button after Google is usable again (hostile review r1).
  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') void read(true) }
    const shown = (e: PageTransitionEvent) => { if (e.persisted) { busyRef.current = false; setBusyState(false) } }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pageshow', shown)
    return () => { document.removeEventListener('visibilitychange', visible); window.removeEventListener('pageshow', shown) }
  }, [read])

  // A timed pause ends by itself (the server reads her as back with no write): so does the card.
  const pausedUntil = settings?.state === 'paused' ? settings.pausedUntil ?? null : null
  useEffect(() => {
    if (!pausedUntil) return
    const left = Date.parse(pausedUntil) - Date.now()
    if (!(left > 0) || left > 8 * 86_400_000) return
    const t = window.setTimeout(() => { void read(true) }, left + 1500)
    return () => window.clearTimeout(t)
  }, [pausedUntil, read])

  // Google's answer, when he came back from «Conectar de nuevo» (read once).
  useEffect(() => {
    const outcome = (location.state as { calendar?: CalendarOutcome } | null)?.calendar
    if (!outcome) return
    navigate(location.pathname, { replace: true, state: null })
    toast.show(outcome.kind === 'error' ? { kind: 'error', message: outcome.message } : OUTCOME[outcome.kind]!)
  }, [location.state, location.pathname, navigate, toast])

  if (!uid || load.kind === 'loading') return <div className={PAGE}><AsistenteTabs className="mb-5" /><PageSkeleton rows={4} /></div>
  if (load.kind === 'gone') return <Navigate to="/app" replace />
  if (load.kind === 'error') {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" />
        <EmptyState className="py-16" tone="muted" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={load.message}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      </div>
    )
  }
  if (load.kind === 'notSetUp' || !settings) {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" />
        <EmptyState className="py-16" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={COPY.notSetUpTitle} line={COPY.notSetUpLine}
          action={{ label: COPY.setUp, onClick: () => navigate('/app/asistente/configurar') }} />
      </div>
    )
  }

  const now = Date.now()
  // ASI-15: stopped by his inmobiliaria (Pausar todas, or his admin turned her off).
  const teamStop = settings.teamStop ?? null
  const ownStatus = statusOf(settings, links.usage)
  const status = teamStop ? 'paused' : ownStatus
  const calendarOff = links.calendar.state === 'needs_reconnect'

  const pause = async (choice: PauseChoice) => {
    if (!claim()) return
    const out = await pauseAsistente(uid, pauseUntil(choice, Date.now(), settings.quietHours))
    release()
    setPausing(false)
    if (!out.ok) {
      toast.show({ kind: 'error', message: out.message })
      return
    }
    if (out.result === 'not_set_up') { void read(); return }
    setSettings(out.settings)
    toast.show({ kind: 'done', message: COPY.pausedToast })
  }

  const resume = async () => {
    if (!claim()) return
    const out = await resumeAsistente(uid)
    release()
    if (!out.ok) {
      toast.show({ kind: 'error', message: out.message })
      return
    }
    // New terms: she stopped until he accepts them; the set-up opens the consent.
    if (out.result === 'needs_consent') { navigate('/app/asistente/configurar'); return }
    if (out.result === 'not_set_up') { void read(); return }
    setSettings(out.settings)
    toast.show({ kind: 'done', message: COPY.resumedToast })
  }

  /** One row's change, at the version read. A stale screen reads again. Throws on failure (the switch slides back). */
  const save = async (patch: Record<string, unknown>) => {
    if (!claim()) throw new Error('busy')
    const out = await saveSettings(uid, patch, settings.version)
    release()
    setChoosing(null)
    if (out.ok) {
      setSettings(out.settings)
      return
    }
    toast.show({ kind: 'error', message: out.message })
    if (out.code === 'stale') void read()
    throw new Error(out.code)
  }
  const saveQuietly = (patch: Record<string, unknown>) => { void save(patch).catch(() => {}) }

  const reconnect = async () => {
    if (!claim()) return
    const out = await startCalendarConnect(uid)
    if (out.ok) {
      rememberCalendarReturn(MINE_RETURN)
      window.location.assign(out.url)
      return
    }
    release()
    toast.show({ kind: 'error', message: COPY.calStartFailed })
  }

  const report = settings.morningReport?.enabled ? settings.morningReport.time : null
  const dialogs: Record<HelpRow, { title: string; options: Option<unknown>[]; current: unknown; patch: (v: unknown) => Record<string, unknown> }> = {
    introduce: {
      title: COPY.introTitle,
      options: (['la', 'el'] as const).map((v) => ({ value: v, label: introduceLabel(v) })),
      current: settings.introduceAs,
      patch: (v) => ({ introduceAs: v }),
    },
    quiet: {
      title: COPY.quietQuestion,
      options: withCurrent(QUIET_CHOICES, settings.quietHours, sameQuiet).map((q) => ({ value: q, label: quietLine(q) })),
      current: QUIET_CHOICES.find((q) => sameQuiet(q, settings.quietHours)) ?? settings.quietHours,
      patch: (v) => ({ preferences: { quietHours: v === null ? null : { start: (v as QuietHours).start, end: (v as QuietHours).end } } }),
    },
    report: {
      title: COPY.reportQuestion,
      options: withCurrent(REPORT_CHOICES, report, (a, b) => a === b).map((t) => ({ value: t, label: reportChoice(t) })),
      current: settings.morningReport === null ? undefined : report,
      patch: (v) => ({ preferences: { morningReport: { enabled: v !== null, time: v } } }),
    },
  }
  const open = choosing ? dialogs[choosing] : null

  return (
    <div className={PAGE}>
      <AsistenteTabs className="mb-5" />
      {!settings.consentCurrent && (
        <Banner tone="action" className="mb-4" action={{ label: COPY.readTerms, onClick: () => navigate('/app/asistente/configurar') }}>
          {COPY.staleTerms}
        </Banner>
      )}
      {calendarOff && (
        <section role="region" aria-label={COPY.calOffTitle} className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-red-soft px-5 py-4">
          <CalendarX className="h-[26px] w-[26px] shrink-0 text-error-strong" strokeWidth={1.8} aria-hidden="true" />
          <div className="min-w-[200px] flex-1">
            <p className="font-sans text-[17px] font-medium leading-6 text-ink">{COPY.calOffTitle}</p>
            <p className="font-sans text-[15px] leading-5 text-ink">{COPY.calOffLine}</p>
          </div>
          <Button variant="main" size="sm" className="w-full sm:w-auto" onClick={() => void reconnect()} disabled={busy}>{COPY.reconnect}</Button>
        </section>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="lg:col-start-1 lg:row-start-1">
          <StatusCard
            title={teamStop ? TEAM_STOP[teamStop] : statusTitle(settings, status, calendarOff)}
            line={teamStop
              ? (ownStatus === 'active' || ownStatus === 'drafts' ? `${TEAM_STOP.line} ${TEAM_STOP.pauseNote}` : TEAM_STOP.line)
              : statusLine(settings, status, now)}
            status={status}
            canResume={!teamStop && settings.state === 'paused'}
            canPause={teamStop ? ownStatus === 'active' || ownStatus === 'drafts' : undefined}
            busy={busy}
            onPause={() => setPausing(true)}
            onResume={() => void resume()}
          />
        </div>
        <div className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <CounterCard usage={links.usage} quiet={status === 'paused'} />
          <ConnectionsCard whatsapp={links.whatsapp} calendar={links.calendar} onConnectCalendar={() => void reconnect()} />
        </div>
        <div className="lg:col-start-1 lg:row-start-2">
          <HelpCard
            settings={settings}
            hours={links.hours}
            onOpen={setChoosing}
            onFollow={(next) => save({ preferences: { quietBuyerFollowUp: { enabled: next } } })}
          />
        </div>
      </div>
      <PauseDialog open={pausing} busy={busy} onClose={() => setPausing(false)} onPause={(c) => void pause(c)} />
      <ChoiceDialog
        open={open !== null}
        title={open?.title ?? ''}
        options={open?.options ?? []}
        current={open?.current}
        busy={busy}
        onClose={() => setChoosing(null)}
        onChoose={(v) => { if (open) saveQuietly(open.patch(v)) }}
      />
    </div>
  )
}

const sameQuiet = (a: QuietHours | null, b: QuietHours | null) => (a === null || b === null ? a === b : a.start === b.start && a.end === b.end)

/** The app's choices, plus his own when it is none of them (set by chat). */
function withCurrent<T>(choices: T[], current: T, same: (a: T, b: T) => boolean): T[] {
  return choices.some((c) => same(c, current)) ? choices : [...choices, current]
}
