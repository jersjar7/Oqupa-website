// ASI-15 — Asistente · el equipo on oqupa.com (boards w-ai-home,
// w-ai-reminded, w-ai-agentoff, w-ai-pauseall, w-ai-paused): for an admin of
// the inmobiliaria, each asesor's asistente this week, Pausar todas /
// Reanudar todas, Encendida per asesor, and Recordarle / Avisarle (the ASI-14
// emails: the server picks the address). Behind the `asistente` server switch;
// the server checks she is an active admin on every read and change (AS-11).
// Never a buyer's name, number or words.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Calendar, Check, ChevronRight, CirclePause, FileText, Mail, MessageCircle, Pause, Play, Sparkles, Unplug, Users } from 'lucide-react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useAuthStore } from '@/stores/authStore'
import { Button, ConfirmDialog, DataTable, DataRow, EmptyState, PageSkeleton, Switch, ToastProvider, useToast } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { readTeam as readCompany } from '@/app/features/inmobiliaria/services/membershipService'
import { ASISTENTE_SWITCH } from '@/app/features/asistenteReportes/reportesWords'
import AsistenteTabs, { TABS_TITLE, TEAM_PATH } from '@/app/features/asistenteMine/components/AsistenteTabs'
import { useTeamAccess } from './teamAccess'
import { isGone, pauseAll, readTeam, remindMember, switchMember, type Member, type Team } from './teamService'
import {
  COPY, activeLine, bookedLine, convLine, firstName, remindLabel, remindToast, titleLine, weekSub,
} from './teamWords'
import { CalendarCell, Person, PrivLine, Stat, StateBadge, WhatsappCell } from './components/TeamParts'

export const PAGE = 'w-full min-w-0 max-w-[1120px] px-4 py-6 sm:px-6'

/** The gate every team page shares: the switch on, and an admin of an inmobiliaria. */
export function useTeamGate(): { state: 'loading' } | { state: 'out' } | { state: 'in'; inmId: string; asesor: boolean } {
  const on = useCapabilitySwitchState(ASISTENTE_SWITCH)
  const access = useTeamAccess()
  const asesor = useAuthStore((s) => !!s.user?.isVerifiedRealtor)
  if (on === 'loading' || access === 'loading') return { state: 'loading' }
  if (!on || !access || !access.admin) return { state: 'out' }
  return { state: 'in', inmId: access.inmId, asesor }
}

export default function EquipoPage() {
  const gate = useTeamGate()
  useSetPageMeta({ title: TABS_TITLE })
  if (gate.state === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  if (gate.state === 'out') return <Navigate to="/app/asistente" replace />
  return (
    <ToastProvider>
      <Equipo inmId={gate.inmId} asesor={gate.asesor} />
    </ToastProvider>
  )
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'gone' } | { kind: 'ready'; team: Team }

function Equipo({ inmId, asesor }: { inmId: string; asesor: boolean }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const claim = () => { if (busyRef.current) return false; busyRef.current = true; setBusy(true); return true }
  const release = () => { busyRef.current = false; setBusy(false) }
  const [confirm, setConfirm] = useState<{ kind: 'pause' } | { kind: 'off'; member: Member } | null>(null)
  const [error, setError] = useState<string | null>(null)
  // A switch slid off while its question was open slides back when the question is cancelled.
  const [epoch, setEpoch] = useState(0)
  const seq = useRef(0)
  useToastLift(useIsDesktop() ? 0 : 64)

  const read = useCallback(async (quiet = false) => {
    const mine = ++seq.current
    if (!quiet) setLoad({ kind: 'loading' })
    const out = await readTeam(inmId)
    if (mine !== seq.current) return
    if (out.ok) { setLoad({ kind: 'ready', team: out.value }); return }
    if (isGone(out.code)) { setLoad({ kind: 'gone' }); return }
    if (!quiet) setLoad({ kind: 'error', message: out.message })
  }, [inmId])
  useEffect(() => { void read() }, [read])
  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') void read(true) }
    document.addEventListener('visibilitychange', visible)
    return () => document.removeEventListener('visibilitychange', visible)
  }, [read])

  if (load.kind === 'gone') return <Navigate to="/app/asistente" replace />
  if (load.kind === 'loading') return <div className={PAGE}><AsistenteTabs className="mb-5" mine={asesor} /><PageSkeleton rows={5} /></div>
  if (load.kind === 'error') {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" mine={asesor} />
        <EmptyState className="py-16" tone="muted" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={load.message}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      </div>
    )
  }

  const team = load.team
  const answering = team.members.filter((m) => m.state === 'on' || m.state === 'drafts').length
  const ended = team.planEnded
  const waOff = team.members.find((m) => m.state === 'whatsapp_off' && m.remind?.kind === 'disconnected')
  const active = team.members.filter((m) => m.enabled).length

  const doPause = async (paused: boolean) => {
    if (!claim()) return
    setError(null)
    const out = await pauseAll(inmId, paused)
    release()
    if (!out.ok) {
      if (confirm) setError(out.message)
      else toast.show({ kind: 'error', message: out.message })
      if (isGone(out.code)) void read()
      return
    }
    setConfirm(null)
    toast.show({ kind: 'done', message: paused ? COPY.pausedToast : COPY.resumedToast })
    void read(true)
  }

  const doSwitch = async (m: Member, on: boolean): Promise<void> => {
    if (!claim()) throw new Error('busy')
    setError(null)
    const out = await switchMember(inmId, m.uid, on)
    release()
    if (!out.ok) {
      if (confirm) setError(out.message)
      else toast.show({ kind: 'error', message: out.message })
      void read(true)
      throw new Error(out.code)
    }
    setEpoch((n) => n + 1)
    setConfirm(null)
    toast.show({ kind: 'done', message: on ? COPY.onToast(firstName(m.name)) : COPY.offToast(firstName(m.name)) })
    void read(true)
  }

  const doRemind = async (m: Member) => {
    if (!m.remind || !claim()) return
    const out = await remindMember(inmId, m.uid, m.remind.kind)
    release()
    if (!out.ok) { toast.show({ kind: 'error', message: out.message }); return }
    toast.show(remindToast(out.value, firstName(m.name)))
    void read(true)
  }

  const onToggle = (m: Member) => (next: boolean) => {
    // Turning one off asks first (board w-ai-agentoff); turning on does not.
    // UI review r1: the switch stays on behind the question (remounted from the server's value) until APAGAR.
    if (!next) { setError(null); setEpoch((n) => n + 1); setConfirm({ kind: 'off', member: m }); return }
    return doSwitch(m, true)
  }

  return (
    <div className={PAGE}>
      <AsistenteTabs className="mb-5" mine={asesor} />
      {ended && <EndedBanner inmId={inmId} />}
      {!ended && team.paused && (
        <section role="region" aria-label={COPY.pausedTitle} className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-surface-muted px-5 py-4">
          <CirclePause className="h-[26px] w-[26px] shrink-0 text-ink" strokeWidth={1.8} aria-hidden="true" />
          <div className="min-w-[200px] flex-1">
            <p className="font-sans text-[17px] font-medium leading-6 text-ink">{COPY.pausedTitle}</p>
            <p className="font-sans text-[15px] leading-5 text-ink">{COPY.pausedLine}</p>
          </div>
          <Button variant="main" size="sm" className="w-full sm:w-auto" disabled={busy} onClick={() => void doPause(false)}>
            <Play className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />{COPY.resumeAll}
          </Button>
        </section>
      )}
      {!ended && !team.paused && waOff && (
        <section role="region" aria-label={COPY.waOffTitle(firstName(waOff.name))} className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-red-soft px-5 py-4">
          <Unplug className="h-[26px] w-[26px] shrink-0 text-error-strong" strokeWidth={1.8} aria-hidden="true" />
          <div className="min-w-[200px] flex-1">
            <p className="font-sans text-[17px] font-medium leading-6 text-ink">{COPY.waOffTitle(firstName(waOff.name))}</p>
            <p className="font-sans text-[15px] leading-5 text-ink">{COPY.waOffLine(firstName(waOff.name))}</p>
          </div>
          {waOff.remind?.sentToday ? (
            <span className="inline-flex h-[46px] items-center gap-2 whitespace-nowrap px-2 font-sans text-[15px] font-medium text-ink-secondary">
              <Check className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />{COPY.sentToday}
            </span>
          ) : (
            <Button variant="main" size="sm" className="w-full sm:w-auto" disabled={busy} onClick={() => void doRemind(waOff)}>
              <Mail className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />{COPY.waOffAction}
            </Button>
          )}
        </section>
      )}

      {!ended && <p className="mb-4 font-sans text-[15px] leading-5 text-ink-secondary">{weekSub(team.name, team.week.from, team.week.to)}</p>}
      {ended ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="ended-keeps">
          <KeepCard to="/app/asistente/conversaciones" icon={MessageCircle} title={COPY.keepConversations} line={COPY.keepConversationsLine} />
          <KeepCard to="/app/visitas" icon={Calendar} title={COPY.keepVisits} line={COPY.keepVisitsLine} />
          <KeepCard to="/app/asistente/reportes" icon={FileText} title={COPY.keepReports} line={COPY.keepReportsLine} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat value={team.totals.conversations} label={COPY.conversations} />
          <Stat value={team.totals.visits} label={COPY.visitsWeek} note={team.totals.visitsByAsistente ? bookedLine(team.totals.visitsByAsistente) : undefined} />
          <Stat value={team.totals.waiting} label={COPY.waiting} />
        </div>
      )}

      <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-3">
        {!ended && <h2 className="font-sans text-[17px] font-medium leading-6 text-ink">{titleLine(team.totals, answering, !!waOff, team.paused)}</h2>}
        {!ended && !team.paused && active > 0 && (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => { setError(null); setConfirm({ kind: 'pause' }) }}>
            <Pause className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />{COPY.pauseAll}
          </Button>
        )}
      </div>

      {team.members.length === 0 ? (
        <EmptyState className="py-12" tone="muted" icon={<Users className="h-[26px] w-[26px]" strokeWidth={2} />} title={COPY.emptyTeam} />
      ) : (
        <DataTable
          label={TABS_TITLE}
          className="[&_table]:min-w-[860px] [&_td]:px-2! [&_th]:px-2!"
          columns={[COPY.colAsesor, COPY.colAsistente, COPY.colWhatsapp, COPY.colCalendar, COPY.colChats, COPY.colVisits, COPY.colWaiting, COPY.colOn, '']}
        >
          {team.members.map((m) => {
            const dash = <span className="text-ink-secondary">—</span>
            return (
              <DataRow key={m.uid} label={`${m.name}, ${COPY.colAsistente}`} onOpen={() => navigate(`${TEAM_PATH}/${m.uid}`)}>
                <td>
                  <span className="flex items-center gap-2.5">
                    <Person name={m.name} photoKey={m.photoKey} />
                    <span className="whitespace-nowrap font-medium">{m.name}{m.you && <span className="ml-1 font-normal text-ink-secondary">{COPY.you}</span>}</span>
                  </span>
                </td>
                <td>
                  <StateBadge state={m.state} />
                  {m.remind?.kind === 'setup' && <span className="block"><RemindAction m={m} busy={busy} onRemind={doRemind} /></span>}
                </td>
                <td>
                  {m.state === 'no_plan' ? dash : <WhatsappCell state={m.whatsapp.state} />}
                  {m.remind?.kind === 'disconnected' && <span className="block"><RemindAction m={m} busy={busy} onRemind={doRemind} /></span>}
                </td>
                <td>{m.state === 'no_plan' ? dash : <CalendarCell state={m.calendar.state} />}</td>
                <td className="font-medium">{m.week && m.state !== 'not_set_up' ? m.week.conversations : dash}</td>
                <td className="font-medium">{m.week && m.state !== 'not_set_up' ? m.week.visits : dash}</td>
                <td className="font-medium">{m.week && m.state !== 'not_set_up' ? m.week.waiting : dash}</td>
                <td>
                  {m.canSwitch && team.paused ? (
                    <PausedSwitch label={`${COPY.colOn}: ${m.name}. ${COPY.pausedSwitch}`} />
                  ) : m.canSwitch ? (
                    <Switch
                      key={`${m.uid}-${epoch}`}
                      label={`${COPY.colOn}: ${m.name}`}
                      hideLabel
                      checked={m.enabled}
                      onChange={onToggle(m)}
                      onError={() => {}}
                    />
                  ) : dash}
                </td>
                {/* UI review r1: the row opens him, shown without hover (the board's VER, as a chevron to fit). */}
                <td aria-hidden="true" className="w-6 pl-0! text-secondary" data-testid="row-opens">
                  <ChevronRight className="h-5 w-5" strokeWidth={2.2} />
                </td>
              </DataRow>
            )
          })}
        </DataTable>
      )}
      <PrivLine className="mt-3" />
      {team.truncated && <p className="mt-2 font-sans text-[14px] text-ink-secondary">{COPY.truncated}</p>}

      <ConfirmDialog
        open={confirm?.kind === 'pause'}
        tone="main"
        leading={<span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-green-soft"><Sparkles className="h-7 w-7 text-secondary" strokeWidth={2} aria-hidden="true" /></span>}
        title={COPY.pauseTitle}
        subtitle={activeLine(active)}
        body={COPY.pauseBody}
        confirmLabel={COPY.pauseAll}
        cancelLabel={COPY.cancel}
        saving={busy}
        error={error}
        onConfirm={() => void doPause(true)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'off'}
        tone="main"
        leading={confirm?.kind === 'off' ? <Person name={confirm.member.name} photoKey={confirm.member.photoKey} size={56} /> : null}
        title={confirm?.kind === 'off' ? COPY.offTitle(firstName(confirm.member.name)) : ''}
        subtitle={confirm?.kind === 'off' && confirm.member.week ? convLine(confirm.member.week.conversations) : undefined}
        body={confirm?.kind === 'off' ? COPY.offBody(firstName(confirm.member.name)) : undefined}
        confirmLabel={COPY.off}
        cancelLabel={COPY.cancel}
        saving={busy}
        error={error}
        onConfirm={() => { if (confirm?.kind === 'off') void doSwitch(confirm.member, false).catch(() => {}) }}
        onCancel={() => { setConfirm(null); setEpoch((n) => n + 1) }}
      />
    </div>
  )
}

/** ASI-19 (J52 w-ai-lapsed): la asistente ended after 14 days without payment. RENOVAR goes to the review page; with Negocio itself ended it goes to Renovar Negocio first. */
function EndedBanner({ inmId }: { inmId: string }) {
  const [negocioEnded, setNegocioEnded] = useState(false)
  useEffect(() => {
    let live = true
    void readCompany(inmId).then((out) => { if (live && out.ok && out.team.places.plan !== 'negocio') setNegocioEnded(true) }).catch(() => {})
    return () => { live = false }
  }, [inmId])
  return (
    <section role="region" aria-label={COPY.endedTitle} className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-surface-muted px-5 py-4">
      <CirclePause className="h-[26px] w-[26px] shrink-0 text-ink" strokeWidth={1.8} aria-hidden="true" />
      <div className="min-w-[200px] flex-1">
        <p className="font-sans text-[17px] font-medium leading-6 text-ink">{COPY.endedTitle}</p>
        <p className="font-sans text-[15px] leading-5 text-ink">{COPY.endedLine}</p>
      </div>
      <Link to={negocioEnded ? '/negocio/activar' : '/negocio/asistente?renovar=1'}
        className={`inline-flex h-[46px] w-full items-center justify-center rounded-full bg-secondary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-secondary-hover sm:w-auto ${FOCUS_RING}`}>
        {COPY.endedRenew}
      </Link>
    </section>
  )
}

/** One of the three things the team keeps (J52): a door, not a number. */
function KeepCard({ to, icon: Icon, title, line }: { to: string; icon: typeof Users; title: string; line: string }) {
  return (
    <Link to={to} className={`flex items-center gap-3 rounded-card bg-white px-5 py-4 shadow-card ${FOCUS_RING}`}>
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green-soft text-green-d"><Icon className="h-5 w-5" strokeWidth={1.8} /></span>
      <span className="min-w-0">
        <span className="block font-sans text-[15px] font-medium leading-5 text-ink">{title}</span>
        <span className="block font-sans text-[14px] leading-5 text-ink-secondary">{line}</span>
      </span>
    </Link>
  )
}

/** Encendida while all are paused: off, not a control (Reanudar todas is the one action). */
function PausedSwitch({ label }: { label: string }) {
  return (
    <span role="img" aria-label={label} className="relative inline-block h-8 w-[52px] rounded-full bg-surface-strong align-middle">
      <span className="absolute left-[3px] top-[3px] size-[26px] rounded-full bg-white shadow-[0_1px_3px_color-mix(in_srgb,var(--color-ink)_25%,transparent)]" />
    </span>
  )
}

/** Recordarle (not set up) or Avisarle (WhatsApp off); «Correo enviado hoy» once sent (board w-ai-reminded). */
function RemindAction({ m, busy, onRemind }: { m: Member; busy: boolean; onRemind: (m: Member) => Promise<void> }) {
  if (!m.remind) return null
  if (m.remind.sentToday) {
    return (
      <span className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap font-sans text-[14px] text-ink-secondary">
        <Check className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />{COPY.sentToday}
      </span>
    )
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void onRemind(m)}
      className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full font-sans text-[14.5px] font-medium text-secondary underline underline-offset-[3px] disabled:opacity-50 ${FOCUS_RING}`}
    >
      <Mail className="h-4 w-4" strokeWidth={2} aria-hidden="true" />{remindLabel(m.remind.kind)}
    </button>
  )
}
