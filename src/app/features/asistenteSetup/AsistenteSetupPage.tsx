// ASI-11 — la asistente's set-up on oqupa.com (/app/asistente/configurar;
// boards w-ai-setup-consent … w-ai-setup-done, b-ai-qr). The same flow, steps
// and words as the app's (ASI-05, spec 06 §16.8), on the same server
// (`asistente.settings`, WA-01's `whatsappOnboard`, LEAD-05's calendar, the
// visit hours): intro → the one consent → up to five numbered steps → Lista.
//
// Progress is computed, never stored: opening the page again starts at the
// first step not done. WhatsApp, Calendar and the agenda are read only between
// the consent and the end of set-up. A failed read keeps a step (as not
// connected); only the server's refusal leaves one out.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, Check, MessageCircle, Sparkles } from 'lucide-react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useAuthStore } from '@/stores/authStore'
import { Button, EmptyState, FilterChip, PageSkeleton, ToastProvider } from '@/app/components/ui'
import { ASISTENTE_SWITCH } from '@/app/features/asistenteReportes/reportesWords'
import { loadStatus, type Launch } from '@/app/features/whatsapp/whatsappService'
import { readCalendarStatus } from '@/app/features/calendar/calendarService'
import type { CalendarOutcome } from '@/app/features/calendar/CalendarReturnPage'
import { getAgenda } from '@/app/features/visitas/visitasService'
import { DAY_KEYS, DAY_NAMES, emptyWeek, weekFromHours, type WeekRanges } from '@/app/features/visitas/hoursRanges'
import { todayKey } from '@/app/features/visitas/visitasWords'
import { HoursEditor } from '@/app/features/visitas/pages/VisitHoursPage'
import {
  finishSetup, giveConsent, isGone, prefsPatch, readSettings, saveSettings, type AsistenteSettings,
} from './setupService'
import {
  CALENDAR_UNAVAILABLE, NO_MEMORY, WHATSAPP_UNAVAILABLE, nextStep, numberOf, progressOf, readMemory, writeMemory,
  type CalendarLink, type SetupMemory, type SetupStep, type WhatsappLink,
} from './setupProgress'
import { COPY, draftsUntil, firstMessage, firstNameOf, maskPhone, readyBody, readyTitle } from './setupWords'
import ConsentDialog from './components/ConsentDialog'
import WhatsappStep from './components/WhatsappStep'
import CalendarStep from './components/CalendarStep'
import PrefsStep, { allAnswered, type PrefsAnswers } from './components/PrefsStep'
import { HerMark, Heading, Lead, PhoneChat, SetupHeader } from './components/parts'

const PAGE = 'w-full max-w-[1040px] px-4 py-6 sm:px-6 sm:py-8'
export const SETUP_PATH = '/app/asistente/configurar'

export default function AsistenteSetupPage() {
  const on = useCapabilitySwitchState(ASISTENTE_SWITCH)
  // For asesores, as the nav and the app's «Tu asistente».
  const asesor = useAuthStore((s) => !!s.user?.isVerifiedRealtor)
  useSetPageMeta({ title: COPY.pageTitle })
  if (on === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  if (!on || !asesor) return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <Setup />
    </ToastProvider>
  )
}

type View = 'intro' | SetupStep | 'done' | 'reports'

interface Links {
  whatsapp: WhatsappLink
  launch: Launch | null
  whatsappReadFailed: boolean
  calendar: CalendarLink
  week: WeekRanges
  hoursOffered: boolean
}

const NO_LINKS: Links = {
  whatsapp: WHATSAPP_UNAVAILABLE, launch: null, whatsappReadFailed: false, calendar: CALENDAR_UNAVAILABLE, week: emptyWeek(), hoursOffered: true,
}

const hasAnyHours = (w: WeekRanges) => DAY_KEYS.some((d) => w[d].length > 0)

async function readWhatsapp(): Promise<Pick<Links, 'whatsapp' | 'launch' | 'whatsappReadFailed'>> {
  const s = await loadStatus()
  // Not reached: keep the step, as not connected.
  if (!s) return { whatsapp: { available: true, connected: false, phoneDisplay: null }, launch: null, whatsappReadFailed: true }
  // "pending" counts as connected: the number is his; the server finishes Meta's subscription on its own.
  const connected = s.state === 'connected' || s.state === 'pending'
  return {
    whatsapp: { available: s.available, connected, phoneDisplay: connected ? s.phoneDisplay : null },
    launch: s.launch,
    // Offered but without Meta's settings: keep the step, as a read that failed.
    whatsappReadFailed: s.available && !connected && !s.launch,
  }
}

async function readCalendar(uid: string): Promise<CalendarLink> {
  const out = await readCalendarStatus(uid)
  if (!out.ok) return out.code === 'error' ? { state: 'not_connected', email: null } : CALENDAR_UNAVAILABLE
  const s = out.status
  // Offered only when it can be connected, or one is (§16.8).
  if (s.state !== 'connected' && !s.canConnect) return CALENDAR_UNAVAILABLE
  return { state: s.state, email: s.email }
}

async function readHours(uid: string): Promise<Pick<Links, 'week' | 'hoursOffered'>> {
  try {
    const out = await getAgenda(uid, todayKey(new Date()), 1)
    if (out.ok) return { week: weekFromHours(out.agenda.hours), hoursOffered: true }
    return { week: emptyWeek(), hoursOffered: out.code !== 'not_available' }
  } catch {
    return { week: emptyWeek(), hoursOffered: true }
  }
}

async function readLinks(uid: string): Promise<Links> {
  const [w, calendar, h] = await Promise.all([readWhatsapp(), readCalendar(uid), readHours(uid)])
  return { ...w, calendar, ...h }
}

function answersOf(s: AsistenteSettings): PrefsAnswers {
  const chosen = s.morningReport !== null && s.followUp !== null
  return {
    quiet: chosen ? s.quietHours : undefined,
    report: s.morningReport ? (s.morningReport.enabled ? s.morningReport.time : null) : undefined,
    follow: s.followUp ?? undefined,
  }
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'gone' } | { kind: 'ready' }

function Setup() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const fullName = useAuthStore((s) => s.user?.name ?? '')
  const navigate = useNavigate()
  const location = useLocation()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [settings, setSettings] = useState<AsistenteSettings | null>(null)
  const [links, setLinks] = useState<Links>(NO_LINKS)
  const [memory, setMemory] = useState<SetupMemory>(NO_MEMORY)
  const [view, setView] = useState<View>('intro')
  const [consentOpen, setConsentOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [answers, setAnswers] = useState<PrefsAnswers>({ quiet: undefined, report: undefined, follow: undefined })
  const [introduceAs, setIntroduceAs] = useState<'la' | 'el'>('la')
  // Google's answer, carried here by /app/calendario (navigation state, read once).
  const [calOutcome, setCalOutcome] = useState<CalendarOutcome | null>(() => (location.state as { calendar?: CalendarOutcome } | null)?.calendar ?? null)
  const seq = useRef(0)
  // Came back from Google this visit: open on the calendar step (read once; clearing the answer never re-reads).
  const fromGoogle = useRef(calOutcome !== null)
  const main = useRef<HTMLDivElement>(null)
  const shownView = useRef<View | null>(null)

  const progress = settings
    ? progressOf({
        settings,
        whatsapp: links.whatsapp,
        calendar: links.calendar,
        hasHours: hasAnyHours(links.week),
        hoursOffered: links.hoursOffered,
        memory,
      })
    : null

  const adopt = useCallback((s: AsistenteSettings) => {
    setSettings(s)
    setIntroduceAs(s.introduceAs)
    setAnswers(answersOf(s))
  }, [])

  /**
   * Where to stand once the settings (and, after the consent, the links) are
   * known. False when a newer read or acceptance started meanwhile: then this
   * one changes nothing. WhatsApp, Calendar and the agenda are read only
   * between the consent and the end of set-up (§16.8).
   */
  const settle = useCallback(async (s: AsistenteSettings, preferCalendar: boolean, mine: number): Promise<boolean> => {
    if (!uid) return false
    const m = readMemory(uid)
    if (s.setupCompleted) {
      if (mine !== seq.current) return false
      if (s.consentCurrent) {
        // Set up already: her page on the website is Reportes (her settings are in the app).
        setView('reports')
      } else {
        // New terms (a new sub-processor): she has stopped until he accepts them (§15.3).
        setView('intro')
        setError(COPY.staleTerms)
        setConsentOpen(true)
      }
      return true
    }
    if (!s.consentCurrent) {
      if (mine !== seq.current) return false
      setMemory(m)
      setView('intro')
      return true
    }
    const l = await readLinks(uid)
    if (mine !== seq.current) return false
    setLinks(l)
    setMemory(m)
    const p = progressOf({ settings: s, whatsapp: l.whatsapp, calendar: l.calendar, hasHours: hasAnyHours(l.week), hoursOffered: l.hoursOffered, memory: m })
    if (preferCalendar && p.steps.includes('calendar')) setView('calendar')
    else setView(nextStep(p) ?? 'introduce')
    return true
  }, [uid])

  const read = useCallback(async () => {
    if (!uid) return
    const mine = ++seq.current
    setLoad({ kind: 'loading' })
    const out = await readSettings(uid)
    if (mine !== seq.current) return
    if (!out.ok) {
      setLoad(isGone(out.code) ? { kind: 'gone' } : { kind: 'error', message: out.message })
      return
    }
    adopt(out.settings)
    if (await settle(out.settings, fromGoogle.current, mine)) setLoad({ kind: 'ready' })
  }, [uid, adopt, settle])
  useEffect(() => { void read() }, [read])

  // A new step: focus its heading, so keyboards and screen readers start there (not on the first view).
  useEffect(() => {
    if (load.kind !== 'ready') return
    if (shownView.current !== null && shownView.current !== view) {
      // The step's heading; the hours editor's comes after its own read, so the page until then.
      const target = main.current?.querySelector<HTMLElement>('h1') ?? main.current
      target?.focus()
    }
    shownView.current = view
  }, [view, load.kind])

  // A step the server stopped offering while he was on it (a re-read): go on to the next one left.
  useEffect(() => {
    if (!progress || view === 'intro' || view === 'done' || view === 'reports') return
    if (!progress.steps.includes(view)) setView(nextStep(progress) ?? 'introduce')
  }, [progress, view])

  // The navigation state is Google's answer for this one visit: drop it from history.
  useEffect(() => {
    if (calOutcome) navigate(SETUP_PATH, { replace: true, state: null })
  }, [calOutcome, navigate])

  if (view === 'reports') return <Navigate to="/app/asistente/reportes" replace />
  if (!uid || load.kind === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  if (load.kind === 'gone') return <Navigate to="/app" replace />
  if (load.kind === 'error' || !settings || !progress) {
    return (
      <div className={PAGE}>
        <EmptyState className="py-16" tone="muted" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />}
          title={load.kind === 'error' ? load.message : COPY.loadError}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      </div>
    )
  }

  const goGone = (code: string, message: string) => {
    if (isGone(code)) setLoad({ kind: 'gone' })
    else setError(message)
  }

  const accept = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const mine = ++seq.current
    const out = await giveConsent(uid, settings.terms)
    if (mine !== seq.current) { setBusy(false); return }
    if (!out.ok) {
      setBusy(false)
      goGone(out.code, out.message)
      return
    }
    adopt(out.settings)
    if (out.result !== 'accepted' && out.result !== 'already_accepted') {
      // stale_terms: new terms meanwhile — he reads them again.
      setBusy(false)
      setError(COPY.staleTerms)
      return
    }
    await settle(out.settings, false, mine)
    setBusy(false)
    setConsentOpen(false)
  }

  const steps = progress.steps
  const at = (step: SetupStep) => steps.indexOf(step)
  const go = (step: SetupStep | undefined) => { setError(null); if (step) setView(step) }
  const forward = (from: SetupStep) => go(steps[at(from) + 1])
  const backward = (from: SetupStep) => go(steps[at(from) - 1])

  const remember = (m: SetupMemory) => { setMemory(m); writeMemory(uid, m) }

  const savePrefs = async () => {
    if (busy || !allAnswered(answers)) return
    setBusy(true)
    setError(null)
    const out = await saveSettings(uid, prefsPatch(answers.quiet ?? null, answers.report ?? null, answers.follow!), settings.version)
    setBusy(false)
    if (!out.ok) return goGone(out.code, out.message)
    if (out.result !== 'ok') {
      // stale: changed elsewhere (her chat, the app). Keep his answers; the next
      // SIGUIENTE saves them at the version now read.
      setSettings(out.settings)
      setError(COPY.saveFailed)
      return
    }
    adopt(out.settings)
    forward('prefs')
  }

  const activate = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    if (settings.introduceAs !== introduceAs) {
      const saved = await saveSettings(uid, { introduceAs }, settings.version)
      if (!saved.ok) { setBusy(false); return goGone(saved.code, saved.message) }
      // stale: keep his choice; ACTIVAR again saves it at the version now read.
      if (saved.result !== 'ok') { setBusy(false); setSettings(saved.settings); setError(COPY.saveFailed); return }
    }
    const out = await finishSetup(uid)
    setBusy(false)
    if (!out.ok) return goGone(out.code, out.message)
    adopt(out.settings)
    if (out.result === 'needs_consent') {
      // The terms changed meanwhile: back to the consent.
      setView('intro')
      setError(COPY.staleTerms)
      setConsentOpen(true)
      return
    }
    setView('done')
  }

  // The hours editor asks before dropping unsaved changes (ATRÁS); its bars do not go back.
  const header = (step: SetupStep, name: string) => (
    <SetupHeader n={numberOf(progress, step)} total={steps.length} name={name}
      onStep={step === 'hours' ? undefined : (n) => go(steps[n - 1])} />
  )

  // `hideUntilOk`: a step whose own button is the one action (CONTINUAR CON META, Google) shows no
  // greyed SIGUIENTE beside it — one obvious action per screen.
  const footer = (step: SetupStep, nextOk: boolean, onNext: () => void, opts: { label?: string; reason?: string; icon?: boolean; hideUntilOk?: boolean } = {}) => {
    const showNext = nextOk || !opts.hideUntilOk
    if (!showNext && at(step) === 0) return null
    return (
      <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:items-start sm:gap-3">
        {/* ATRÁS is a quiet text button: SIGUIENTE stays the one obvious action. */}
        {at(step) > 0 && <Button variant="ghost" className="w-full sm:w-auto" onClick={() => backward(step)} disabled={busy}>{COPY.back}</Button>}
        {showNext && (
          <Button variant="main" className="w-full sm:w-auto sm:min-w-[220px]" disabled={!nextOk} reason={!nextOk ? opts.reason : undefined}
            isLoading={busy} onClick={onNext}>
            {opts.icon && <Sparkles aria-hidden="true" className="mr-2 size-[18px]" strokeWidth={2} />}
            {opts.label ?? COPY.next}
          </Button>
        )}
      </div>
    )
  }

  const errorLine = error && <p role="alert" className="mt-4 font-sans text-[15px] leading-5 text-error-strong">{error}</p>

  return (
    <div className={`${PAGE} outline-none`} ref={main} tabIndex={-1}>
      {view === 'intro' && (
        <div className="mx-auto max-w-[560px] pt-4 text-center sm:pt-10">
          <div className="flex justify-center"><HerMark size={72} /></div>
          <ul className="mx-auto mt-8 max-w-[460px] space-y-4 text-left">
            {COPY.introLines.map((t, i) => {
              const Icon = [MessageCircle, CalendarDays, Sparkles, Check][i]!
              return (
                <li key={t} className="flex items-start gap-3 font-sans text-base leading-6 text-ink">
                  <Icon aria-hidden="true" className="mt-0.5 size-[22px] shrink-0 text-secondary" strokeWidth={2} />
                  <span>{t}</span>
                </li>
              )
            })}
          </ul>
          <div className="mt-10 flex flex-col items-center gap-2">
            <Button variant="main" className="w-full sm:w-[280px]" onClick={() => { setError(null); setConsentOpen(true) }}>{COPY.start}</Button>
            <p className="font-sans text-[15px] text-ink-secondary">{COPY.startHint}</p>
          </div>
        </div>
      )}

      {view === 'whatsapp' && (
        <>
          {header('whatsapp', COPY.waName)}
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <div>
              <WhatsappStep
                link={links.whatsapp}
                launch={links.launch}
                readFailed={links.whatsappReadFailed}
                onConnected={(phoneDisplay) => setLinks((l) => ({
                  ...l, whatsapp: { available: true, connected: true, phoneDisplay }, whatsappReadFailed: false,
                }))}
                onRetryRead={async () => { const w = await readWhatsapp(); setLinks((l) => ({ ...l, ...w })) }}
              />
              {errorLine}
              {footer('whatsapp', links.whatsapp.connected, () => forward('whatsapp'), { hideUntilOk: true })}
            </div>
            <div className="hidden lg:block">
              <PhoneChat label={COPY.introduceBody} buyer={COPY.buyerHello} her={firstMessage(introduceAs, fullName)} />
            </div>
          </div>
        </>
      )}

      {view === 'calendar' && (
        <>
          {header('calendar', COPY.calName)}
          <CalendarStep
            uid={uid}
            link={links.calendar}
            outcome={calOutcome}
            skipped={memory.calendarSkipped && links.calendar.state !== 'connected'}
            onSkip={() => { setCalOutcome(null); remember({ ...memory, calendarSkipped: true }) }}
            onUnskip={() => { setCalOutcome(null); remember({ ...memory, calendarSkipped: false }) }}
          />
          {errorLine}
          {footer('calendar', links.calendar.state === 'connected' || memory.calendarSkipped, () => forward('calendar'), { hideUntilOk: true })}
        </>
      )}

      {view === 'hours' && (
        <HoursEditor
          setup={{
            header: header('hours', COPY.hoursName),
            help: COPY.hoursBody,
            onBack: () => backward('hours'),
            onSkip: () => { remember({ ...memory, hoursSkipped: true }); forward('hours') },
            onNext: () => {
              // Read again so Lista shows what was saved.
              void readHours(uid).then((h) => setLinks((l) => ({ ...l, ...h })))
              forward('hours')
            },
            labels: { back: COPY.back, skip: COPY.notNow, next: COPY.next },
            showBack: at('hours') > 0,
          }}
        />
      )}

      {view === 'prefs' && (
        <>
          {header('prefs', COPY.prefsName)}
          <PrefsStep firstName={firstNameOf(fullName)} answers={answers} onChange={(a) => { setError(null); setAnswers(a) }} />
          {errorLine}
          {footer('prefs', allAnswered(answers), () => void savePrefs(), { reason: COPY.answerAll })}
        </>
      )}

      {view === 'introduce' && (
        <>
          {header('introduce', COPY.introduceName)}
          {/* Phone: words, choice, her message, then the buttons — the message changes in sight.
              Computer: her message on the left, the rest on the right (board w-ai-setup4). */}
          <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
            <div className="lg:col-start-2 lg:row-start-1">
              <Heading>{COPY.introduceTitle}</Heading>
              <Lead>{COPY.introduceBody}</Lead>
              <p className="mt-6 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary" id="introduce-label">{COPY.introduceLabel}</p>
              <div role="group" aria-labelledby="introduce-label" className="mt-2 flex flex-wrap gap-2">
                <FilterChip selected={introduceAs === 'la'} onToggle={() => setIntroduceAs('la')}>La asistente</FilterChip>
                <FilterChip selected={introduceAs === 'el'} onToggle={() => setIntroduceAs('el')}>El asistente</FilterChip>
              </div>
            </div>
            <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
              <PhoneChat label={COPY.introduceBody} buyer={COPY.buyerHello} her={firstMessage(introduceAs, fullName)} />
            </div>
            <div className="lg:col-start-2 lg:row-start-2 [&>div:last-child]:mt-0">
              {errorLine}
              {footer('introduce', true, () => void activate(), { label: COPY.activate, icon: true })}
            </div>
          </div>
        </>
      )}

      {view === 'done' && (
        <Done
          settings={settings}
          links={links}
          onReports={() => navigate('/app/asistente/reportes')}
        />
      )}

      <ConsentDialog
        open={consentOpen}
        terms={settings.terms}
        busy={busy}
        error={consentOpen ? error : null}
        onAccept={() => void accept()}
        onClose={() => { if (!busy) { setConsentOpen(false); setError(null) } }}
      />
    </div>
  )
}

function Done({ settings, links, onReports }: { settings: AsistenteSettings; links: Links; onReports: () => void }) {
  const days = DAY_KEYS.filter((d) => links.week[d].length > 0).map((d) => DAY_NAMES[d].toLowerCase())
  const rows: Array<[string, string]> = [
    ...(links.whatsapp.available || links.whatsapp.connected
      ? [[COPY.doneWhatsapp, links.whatsapp.connected ? (links.whatsapp.phoneDisplay ? maskPhone(links.whatsapp.phoneDisplay) : COPY.waConnected) : COPY.notConnected] as [string, string]]
      : []),
    ...(links.calendar.state !== 'unavailable'
      ? [[COPY.doneCalendar, links.calendar.state === 'connected' ? links.calendar.email ?? COPY.calConnected : COPY.notConnected] as [string, string]]
      : []),
    ...(links.hoursOffered ? [[COPY.doneHours, days.length ? days.join(', ') : COPY.noHours] as [string, string]] : []),
  ]
  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center pt-4 text-center sm:pt-10">
      <HerMark size={88} />
      <div className="mt-6"><Heading>{readyTitle(settings.introduceAs)}</Heading></div>
      <p className="mt-3 font-sans text-base leading-6 text-ink-secondary">{readyBody(settings.introduceAs)}</p>
      {settings.draftsOnlyUntil && (
        <p className="mt-4 inline-block rounded-full bg-yellow-soft px-3 py-1 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink">
          {draftsUntil(settings.draftsOnlyUntil)}
        </p>
      )}
      {rows.length > 0 && (
        <dl className="mt-8 w-full divide-y divide-border rounded-2xl border border-border bg-white text-left shadow-light">
          {rows.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="font-sans text-base font-medium text-ink">{k}</dt>
              <dd className="min-w-0 break-words font-sans text-[15px] text-ink-secondary sm:text-right">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Button variant="main" className="mt-8 w-full sm:w-[280px]" onClick={onReports}>{COPY.seeReports}</Button>
    </div>
  )
}
