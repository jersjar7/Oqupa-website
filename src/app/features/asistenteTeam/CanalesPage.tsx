// IA-12 — Canales on oqupa.com for the administradora (boards w-ch-home,
// w-ch-wa, w-ch-routing, w-ch-hours, w-ch-usage, w-ch-fail, w-ch-pause,
// w-ch-disconnect, b-ch-resp; platform spec 06 §23). WhatsApp Business across
// the team: each asesor's own number, his asistente and her count against
// 950; whom each listing's chat reaches («Sin asesor»: nobody, so la
// asistente does not answer there); each asesor's hours, read-only; the
// month's use and failures; Pausar canal (AS-11's pause of every asistente —
// WhatsApp is the only channel) and her OWN Desconectar. She never acts on
// another asesor's WhatsApp: each connects and disconnects his own number;
// her lever over one asesor is Apagar, on Equipo. The server decides every
// read (asistente.teamChannels: an active admin, in the company's account).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ChartColumn, Check, ChevronRight, CirclePause, Clock, Info, Lock, MessageCircle, Play, Route as RouteIcon, Sparkles, TriangleAlert, Unplug, UsersRound, VolumeX } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { BackLink, Button, ConfirmDialog, DataTable, EmptyState, PageSkeleton, ToastProvider, useToast } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { thumbnail } from '@/lib/imageUrl'
import AsistenteTabs, { TABS_TITLE, TEAM_PATH } from '@/app/features/asistenteMine/components/AsistenteTabs'
import { CHANNEL_PREVIEWS_SWITCH, CHANNEL_PREVIEW_ROUTES } from '@/app/features/channelPreviews/channelPreviewWords'
import { ChannelChip } from '@/app/features/channelPreviews/components/PreviewParts'
import NotifyMeButton from '@/app/features/channelPreviews/components/NotifyMeButton'
import { disconnectWhatsapp } from '@/app/features/whatsapp/whatsappService'
import { PAGE, useTeamGate } from './EquipoPage'
import { isGone, pauseAll } from './teamService'
import { readChannels, type ChannelMember, type Channels } from './canalesService'
import {
  CANALES, CH, channelBadge, connectedLine, failureLine, failuresLine, failuresTotal, fmt, healthLines, healthOf, idleLine, listingLine,
  messagesLine, messagesTotal, priceLine, quietLine, whenLine, withAsistente,
} from './canalesWords'
import { COPY, firstName } from './teamWords'
import { Person, StateBadge } from './components/TeamParts'

export type CanalesView = 'home' | 'whatsapp' | 'chats' | 'hours' | 'usage'

const LINK_BUTTON = `inline-flex h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-[18px] font-sans text-button-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft ${FOCUS_RING}`

export default function CanalesPage({ view }: { view: CanalesView }) {
  const gate = useTeamGate()
  useSetPageMeta({ title: TABS_TITLE })
  if (gate.state === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  if (gate.state === 'out') return <Navigate to="/app/asistente" replace />
  return (
    <ToastProvider>
      <Canales inmId={gate.inmId} asesor={gate.asesor} view={view} />
    </ToastProvider>
  )
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'gone' } | { kind: 'ready'; c: Channels }

function Canales({ inmId, asesor, view }: { inmId: string; asesor: boolean; view: CanalesView }) {
  const toast = useToast()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [confirm, setConfirm] = useState<'pause' | 'disconnect' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)
  useToastLift(useIsDesktop() ? 0 : 64)

  const read = useCallback(async (quiet = false) => {
    const mine = ++seq.current
    if (!quiet) setLoad({ kind: 'loading' })
    const out = await readChannels(inmId)
    if (mine !== seq.current) return
    if (out.ok) { setLoad({ kind: 'ready', c: out.value }); return }
    if (isGone(out.code)) { setLoad({ kind: 'gone' }); return }
    if (!quiet) setLoad({ kind: 'error', message: out.message })
  }, [inmId])
  useEffect(() => { void read() }, [read])

  const tabs = <AsistenteTabs className="mb-5" mine={asesor} />
  if (load.kind === 'gone') return <Navigate to="/app/asistente" replace />
  if (load.kind === 'loading') return <div className={PAGE}>{tabs}<PageSkeleton rows={5} /></div>
  if (load.kind === 'error') {
    return (
      <div className={PAGE}>
        {tabs}
        <EmptyState className="py-16" tone="muted" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={load.message}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      </div>
    )
  }
  const c = load.c
  const claim = () => { if (busyRef.current) return false; busyRef.current = true; setBusy(true); return true }
  const release = () => { busyRef.current = false; setBusy(false) }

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
    toast.show({ kind: 'done', message: paused ? CH.pausedToast : CH.resumedToast })
    void read(true)
  }
  const doDisconnect = async () => {
    if (!claim()) return
    setError(null)
    const res = await disconnectWhatsapp()
    release()
    if (res === 'failed') { setError(CH.disconnectFailed); return }
    setConfirm(null)
    toast.show({ kind: 'done', message: CH.disconnectedToast })
    void read(true)
  }

  return (
    <div className={PAGE}>
      {tabs}
      {view === 'home' && <Home c={c} />}
      {view === 'whatsapp' && (
        <Whatsapp c={c} busy={busy} onPause={() => { setError(null); setConfirm('pause') }} onResume={() => void doPause(false)}
          onDisconnect={() => { setError(null); setConfirm('disconnect') }} />
      )}
      {view === 'chats' && <Chats c={c} />}
      {view === 'hours' && <Hours c={c} />}
      {view === 'usage' && <Usage c={c} />}

      <ConfirmDialog
        open={confirm === 'pause'}
        tone="main"
        leading={<WaChip size={56} />}
        title={CH.pauseTitle}
        body={<>{CH.pauseBody}<span className="mt-2 block text-ink-secondary">{CH.pauseNote}</span></>}
        confirmLabel={CH.pause}
        cancelLabel={CH.cancel}
        saving={busy}
        error={error}
        onConfirm={() => void doPause(true)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'disconnect'}
        tone="destructive"
        leading={<span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-red-soft"><Unplug className="h-7 w-7 text-error-strong" strokeWidth={1.8} aria-hidden="true" /></span>}
        title={CH.disconnectTitle}
        body={CH.disconnectBody}
        confirmLabel={CH.disconnect}
        cancelLabel={CH.cancel}
        saving={busy}
        error={error}
        onConfirm={() => void doDisconnect()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}

// --- Pieces ---------------------------------------------------------------------------

function WaChip({ size = 48 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center bg-secondary" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}>
      <MessageCircle className="text-white" style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={1.8} />
    </span>
  )
}

function ChannelBadge({ text, tone }: { text: string; tone: 'on' | 'neutral' }) {
  return (
    <span className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-sans text-[12.5px] font-medium uppercase tracking-[0.4px] text-ink ${tone === 'on' ? 'bg-green-soft' : 'bg-surface-muted'}`}>
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${tone === 'on' ? 'bg-secondary' : 'bg-ink-secondary'}`} />{text}
    </span>
  )
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-8 items-center whitespace-nowrap rounded-full bg-green-soft px-3 font-sans text-[14px] font-medium text-green-d">{children}</span>
}

function SubHead({ back, backTo, title, badge, right }: { back: string; backTo: string; title: string; badge?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <BackLink to={backTo}>{back}</BackLink>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">{title}</h1>
          {badge}
        </div>
      </div>
      {right}
    </div>
  )
}

/** «640 de 950» with its bar. */
function CapBar({ count, cap }: { count: number; cap: number }) {
  const pct = Math.min(100, Math.round((count / cap) * 100))
  const fill = count >= cap ? 'bg-ink-tertiary' : count >= 900 ? 'bg-primary' : count >= 700 ? 'bg-accent' : 'bg-secondary'
  return (
    <span className="flex items-center gap-2.5 lg:min-w-[150px]">
      {/* UI r1: the bar only where there is room; below 1024 px the words alone. */}
      <span aria-hidden="true" className="hidden h-2 flex-1 overflow-hidden lg:block rounded-full bg-surface-strong"><span className={`block h-full rounded-full ${fill}`} style={{ width: `${pct}%` }} /></span>
      <span className="w-[76px] whitespace-nowrap text-right text-ink">{`${fmt(count)} de ${fmt(cap)}`}</span>
    </span>
  )
}

const dash = <span className="text-ink-secondary">—</span>

/** UI r2: below 768 px each table is a list — a status never hides behind a sideways scroll. */
/** `wide`: a five-column table, a list up to 1024 px (IA-14 UI r1: at 768 its status column was cut). */
function PhoneList({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <ul aria-label={label} className={`overflow-hidden rounded-card bg-white shadow-card ${wide ? 'lg:hidden' : 'md:hidden'}`}>{children}</ul>
}
const PHONE_ITEM = 'flex gap-3 border-b border-border px-4 py-3.5 last:border-b-0'
const msgsLine = (m: ChannelMember): string | null =>
  (m.messages ? `${fmt(m.messages.count)} de ${fmt(m.messages.cap)} mensajes` : null)
const failsWord = (n: number | null): string | null => (n === null ? null : `${n} ${n === 1 ? 'falla' : 'fallas'}`)

function Note({ icon, children, className = '' }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return <p className={`flex items-start gap-2.5 font-sans text-[14.5px] leading-5 text-ink ${className}`}><span className="mt-0.5 shrink-0 text-ink-secondary">{icon}</span><span>{children}</span></p>
}

function Card({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  return <section aria-label={label} className={`rounded-card bg-white shadow-card ${className}`}>{children}</section>
}

// --- Canales (w-ch-home) -----------------------------------------------------------------

function Home({ c }: { c: Channels }) {
  const previews = useCapabilitySwitchState(CHANNEL_PREVIEWS_SWITCH) === true
  const badge = channelBadge(c)
  const fails = failuresTotal(c)
  const anyone = c.members.some((m) => m.whatsapp.state !== 'not_connected')
  const health = healthLines(c)
  return (
    <>
      <Card label={CH.wa} className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5 sm:px-6">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <WaChip size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{CH.wa}</h2>
              <ChannelBadge {...badge} />
            </div>
            <p className="mt-1 font-sans text-[15px] leading-5 text-ink">{c.paused ? CH.waPausedLine : anyone ? CH.waLine : CH.waNoneLine}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Chip>{connectedLine(c)}</Chip>
              <Chip>{messagesLine(messagesTotal(c))}</Chip>
              {fails ? <Chip>{failuresLine(fails)}</Chip> : null}
            </div>
          </div>
        </div>
        <Link to={CANALES.whatsapp} className={`${LINK_BUTTON} w-full sm:w-auto`}>{CH.manage}</Link>
        {/* IA-14 (b-ch-card): who must link WhatsApp again, who has gone quiet. Soft yellow: someone must act; never red. */}
        {health.length > 0 && (
          <div className="flex w-full flex-col gap-3 rounded-[14px] bg-yellow-soft px-4 py-3.5 sm:basis-full sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-ink" strokeWidth={1.8} aria-hidden="true" />
              <div className="min-w-0 font-sans text-[15px] leading-5 text-ink">
                {health.map((line) => <p key={line}>{line}</p>)}
              </div>
            </div>
            <Link to={CANALES.whatsapp} className={`inline-flex min-h-11 items-center justify-center gap-1 self-start whitespace-nowrap px-1 font-sans text-[15px] font-medium text-green-d underline-offset-[3px] hover:underline sm:self-center ${FOCUS_RING}`}>
              {CH.seeAsesores}<ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            </Link>
          </div>
        )}
      </Card>
      {previews && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {[
            { key: 'instagram' as const, name: 'Instagram', line: CH.igLine, to: CHANNEL_PREVIEW_ROUTES.instagram },
            { key: 'facebook' as const, name: 'Facebook', line: CH.fbLine, to: CHANNEL_PREVIEW_ROUTES.accounts },
          ].map((p) => (
            <Card key={p.name} label={p.name} className="flex flex-col px-5 py-5">
              <div className="flex items-start gap-4">
                <ChannelChip channel={p.key} size={48} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{p.name}</h2>
                    <ChannelBadge text={CH.soon} tone="neutral" />
                  </div>
                  <p className="mt-1 font-sans text-[15px] leading-5 text-ink">{p.line}</p>
                </div>
              </div>
              {/* IA-17 design review r1: the button spans the card (it overflowed at 768 inside the text column); button first, link under it, as on the phone. */}
              <NotifyMeButton channel={p.key} className="mt-4" />
              <Link to={p.to} className={`mt-1 inline-flex min-h-11 items-center justify-center gap-1 self-center px-3 font-sans text-[15px] font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}>{CH.seeHow}<ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" /></Link>
            </Card>
          ))}
        </div>
      )}
      <div className="mt-4 flex items-start gap-3.5 rounded-card bg-surface-muted px-5 py-4">
        <UsersRound className="mt-0.5 h-6 w-6 shrink-0 text-secondary" strokeWidth={1.8} aria-hidden="true" />
        <div>
          <p className="font-sans text-[15px] font-medium leading-5 text-ink">{CH.oneRule}</p>
          <p className="font-sans text-[15px] leading-5 text-ink">{CH.oneRuleLine}</p>
        </div>
      </div>
    </>
  )
}

// --- WhatsApp Business (w-ch-wa) ---------------------------------------------------------

function WaState({ m }: { m: ChannelMember }) {
  const w = m.whatsapp
  if (w.state === 'not_connected') return <span className="whitespace-nowrap text-ink-secondary">{CH.notConnected}</span>
  return (
    <span className="block">
      <span className="block whitespace-nowrap">{w.phone ?? (w.state === 'pending' ? CH.connecting2 : CH.disconnected)}</span>
      {w.state === 'pending' && <span className="block whitespace-nowrap text-[13.5px] text-ink-secondary">{CH.connecting}</span>}
      {w.state === 'connected' && w.idleDays !== null && (
        <span className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[14.5px] text-ink">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-warning" />{idleLine(w.idleDays)}
        </span>
      )}
      {w.state === 'disconnected' && (
        // IA-14 UI r1 #4: the same yellow dot as a quiet number — he must act.
        <span className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[14.5px] text-ink">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-warning" />{w.by === 'asesor' ? CH.byHim : w.by === 'meta' ? CH.byMeta : CH.reconnect}
        </span>
      )}
    </span>
  )
}

function Whatsapp({ c, busy, onPause, onResume, onDisconnect }: {
  c: Channels; busy: boolean; onPause: () => void; onResume: () => void; onDisconnect: () => void
}) {
  const me = c.members.find((m) => m.you)
  const mine = me && (me.whatsapp.state === 'connected' || me.whatsapp.state === 'pending')
  const canPause = !c.paused && withAsistente(c).length > 0
  const health = healthOf(c)
  return (
    <>
      <SubHead
        back={CH.back}
        backTo={CANALES.home}
        title={CH.wa}
        badge={<ChannelBadge {...channelBadge(c)} />}
        right={canPause ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={onPause}>{CH.pause}</Button>
        ) : null}
      />
      {c.paused && (
        <section role="region" aria-label={CH.pausedBanner} className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-surface-muted px-5 py-4">
          <CirclePause className="h-[26px] w-[26px] shrink-0 text-ink" strokeWidth={1.8} aria-hidden="true" />
          <div className="min-w-[200px] flex-1">
            <p className="font-sans text-[17px] font-medium leading-6 text-ink">{CH.pausedBanner}</p>
            <p className="font-sans text-[15px] leading-5 text-ink">{CH.pausedBannerLine}</p>
          </div>
          <Button variant="main" size="sm" className="w-full sm:w-auto" disabled={busy} onClick={onResume}>
            <Play className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />{CH.resume}
          </Button>
        </section>
      )}
      {/* UI r1: the table takes the whole width (it was cut beside the cards at 1280); the cards below it. */}
      <div className="flex flex-col gap-4">
        <PhoneList label={CH.wa} wide>
          {c.members.map((m) => (
            <li key={m.uid} className={PHONE_ITEM}>
              <Person name={m.name} photoKey={m.photoKey} size={36} />
              <div className="min-w-0 flex-1 font-sans text-[15px] leading-5 text-ink">
                <p className="font-medium">{m.name}{m.you && <span className="ml-1 font-normal text-ink-secondary">{COPY.you}</span>}</p>
                <div className="mt-1.5"><StateBadge state={m.state} /></div>
                {m.state !== 'no_plan' && m.state !== 'plan_ended' && <div className="mt-1.5 text-[14.5px]"><WaState m={m} /></div>}
                {m.messages && <p className="mt-1 text-[14.5px] text-ink-secondary">{[msgsLine(m), failsWord(m.failures)].filter(Boolean).join(' · ')}</p>}
              </div>
            </li>
          ))}
        </PhoneList>
        <DataTable label={CH.wa} className="hidden lg:block [&_table]:min-w-[600px]" columns={[CH.colAsesor, CH.colWhatsapp, CH.colAsistente, CH.colMessages, CH.colFailures]}>
          {c.members.map((m) => (
            <tr key={m.uid} aria-label={m.name} className="h-[68px] border-b border-border last:border-b-0 [&>td]:px-3 [&>td]:py-2 [&>td]:align-middle">
              <td>
                <span className="flex items-center gap-2.5">
                  <Person name={m.name} photoKey={m.photoKey} size={34} />
                  <span className="whitespace-nowrap font-medium">{m.name}{m.you && <span className="ml-1 font-normal text-ink-secondary">{COPY.you}</span>}</span>
                </span>
              </td>
              <td>{m.state === 'no_plan' || m.state === 'plan_ended' ? dash : <WaState m={m} />}</td>
              <td><StateBadge state={m.state} /></td>
              <td>{m.messages ? <CapBar count={m.messages.count} cap={m.messages.cap} /> : dash}</td>
              <td className="font-medium">{m.failures === null ? dash : m.failures}</td>
            </tr>
          ))}
        </DataTable>
        {/* Avisarle por correo said once, under the last card shown. */}
        {health.off.length > 0 && <Relink remind={health.quiet.length === 0} many={health.off.length + health.quiet.length > 1} />}
        {health.quiet.length > 0 && <KeepLinked many={health.off.length + health.quiet.length > 1} />}
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <Card label={CH.linksTitle} className="px-2 py-1">
            {[
              { to: CANALES.chats, icon: RouteIcon, text: CH.routing },
              { to: CANALES.hours, icon: Clock, text: CH.hours },
              { to: CANALES.usage, icon: ChartColumn, text: CH.usage },
            ].map(({ to, icon: Icon, text }) => (
              <Link key={to} to={to} className={`flex min-h-14 items-center gap-3 rounded-[12px] border-b border-border px-3 last:border-b-0 hover:bg-surface-muted ${FOCUS_RING}`}>
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green-soft"><Icon className="h-5 w-5 text-secondary" strokeWidth={1.8} /></span>
                <span className="flex-1 font-sans text-[15.5px] font-medium text-ink">{text}</span>
                <ChevronRight className="h-5 w-5 text-ink-secondary" strokeWidth={2} aria-hidden="true" />
              </Link>
            ))}
          </Card>
          <Card label={CH.ownTitle} className="px-5 py-4">
            <p className="font-sans text-[15px] leading-5 text-ink">{CH.eachOwn}</p>
            <p className="mt-1 font-sans text-[15px] leading-5 text-ink">
              {CH.stopOne}{' '}
              <Link to={TEAM_PATH} className={`font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`}>{CH.stopOneLink}</Link>.
            </p>
            {mine && (
              <button type="button" disabled={busy} onClick={onDisconnect}
                className={`mt-3 flex min-h-12 w-full items-center gap-3 rounded-[12px] px-1 text-left font-sans text-[15.5px] font-medium text-error-strong hover:bg-red-soft disabled:opacity-50 ${FOCUS_RING}`}>
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-soft"><Unplug className="h-5 w-5" strokeWidth={1.8} /></span>
                {CH.disconnectMine}
              </button>
            )}
          </Card>
        </div>
      </div>
      {c.truncated && <p className="mt-3 font-sans text-[14px] text-ink-secondary">{COPY.truncated}</p>}
    </>
  )
}

/**
 * IA-14: how an asesor links his WhatsApp again — she cannot do it for him:
 * each connects his own number. Said of him, in one voice. No cause is named.
 */
function Relink({ remind, many }: { remind: boolean; many: boolean }) {
  return (
    <Card label={CH.relinkTitle} className="px-5 py-4">
      <h2 className="font-sans text-[15.5px] font-medium leading-6 text-ink">{CH.relinkTitle}</h2>
      <ol className="mt-2 flex flex-col gap-2.5">
        {CH.relinkSteps.map((t, i) => (
          <li key={t} className="flex items-start gap-3 font-sans text-[15px] leading-5 text-ink">
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary font-sans text-[13px] font-medium text-white">{i + 1}</span>
            <span className="min-w-0 pt-0.5">{t}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2.5 pl-9 font-sans text-[14px] leading-5 text-ink-secondary">{CH.relinkWeb}</p>
      {remind && <RemindLine many={many} />}
    </Card>
  )
}

/** IA-14: an asesor quiet 10 days or more — what keeps his WhatsApp linked. */
function KeepLinked({ many }: { many: boolean }) {
  return (
    <Card label={CH.keepTitle} className="px-5 py-4">
      <h2 className="font-sans text-[15.5px] font-medium leading-6 text-ink">{CH.keepTitle}</h2>
      <p className="mt-1 font-sans text-[15px] leading-5 text-ink">{CH.idleHelp}</p>
      <RemindLine many={many} />
    </Card>
  )
}

function RemindLine({ many }: { many: boolean }) {
  return (
    <p className="mt-3 font-sans text-[15px] leading-5 text-ink">
      {many ? CH.remindBeforeMany : CH.remindBefore}{' '}
      <Link to={TEAM_PATH} className={`font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`}>{CH.stopOneLink}</Link>.
    </p>
  )
}

// --- A quién le llega cada chat (w-ch-routing) --------------------------------------------

function Chats({ c }: { c: Channels }) {
  const byUid = new Map(c.members.map((m) => [m.uid, m]))
  return (
    <>
      <SubHead back={CH.wa} backTo={CANALES.whatsapp} title={CH.routing} />
      {/* UI r1: the table takes the whole width (its last column was cut at 1280); the note below. */}
      <div className="flex flex-col gap-4">
        {c.listings.length === 0 ? (
          <EmptyState className="py-12" tone="muted" icon={<RouteIcon className="h-[26px] w-[26px]" strokeWidth={2} />} title={CH.noListings} />
        ) : (
          <>
          <PhoneList label={CH.routing}>
            {c.listings.map((l) => {
              const m = l.asesorUid ? byUid.get(l.asesorUid) : undefined
              return (
                <li key={l.id} className={PHONE_ITEM}>
                  {l.photoKey
                    ? <img src={thumbnail(l.photoKey)} alt="" className="h-12 w-16 shrink-0 rounded-[10px] object-cover" loading="lazy" />
                    : <span aria-hidden="true" className="h-12 w-16 shrink-0 rounded-[10px] bg-surface-muted" />}
                  <div className="min-w-0 flex-1 font-sans text-[15px] leading-5 text-ink">
                    <p className="font-medium">{priceLine(l)}</p>
                    <p className="text-[14px] text-ink-secondary">{listingLine(l)}</p>
                    <p className="mt-1.5 text-[14.5px]">{`${CH.colAttends}: `}<span className={m ? 'font-medium' : 'text-ink-secondary'}>{m ? m.name : l.asesor === 'gone' ? CH.gone : CH.noAsesor}</span></p>
                    <p className="text-[14.5px]">{`${CH.colAnswers}: `}<span className={l.answers ? 'font-medium text-secondary' : 'text-ink-secondary'}>{l.answers ? CH.yes : CH.no}</span></p>
                  </div>
                </li>
              )
            })}
          </PhoneList>
          <DataTable label={CH.routing} className="hidden md:block [&_table]:min-w-[600px]" columns={[CH.colListing, CH.colAttends, CH.colAnswers]}>
            {c.listings.map((l) => {
              const m = l.asesorUid ? byUid.get(l.asesorUid) : undefined
              return (
                <tr key={l.id} aria-label={`${priceLine(l)}, ${listingLine(l)}`} className="h-[72px] border-b border-border last:border-b-0 [&>td]:px-3 [&>td]:py-2 [&>td]:align-middle">
                  <td>
                    <span className="flex items-center gap-3">
                      {l.photoKey
                        ? <img src={thumbnail(l.photoKey)} alt="" className="h-12 w-16 shrink-0 rounded-[10px] object-cover" loading="lazy" />
                        : <span aria-hidden="true" className="h-12 w-16 shrink-0 rounded-[10px] bg-surface-muted" />}
                      <span className="min-w-0">
                        <span className="block whitespace-nowrap font-medium">{priceLine(l)}</span>
                        <span className="block whitespace-nowrap text-[14px] text-ink-secondary">{listingLine(l)}</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    {m ? (
                      <span className="flex items-center gap-2"><Person name={m.name} photoKey={m.photoKey} size={30} /><span className="whitespace-nowrap">{m.name}</span></span>
                    ) : (
                      <span className="whitespace-nowrap text-ink-secondary">{l.asesor === 'gone' ? CH.gone : CH.noAsesor}</span>
                    )}
                  </td>
                  <td>
                    {l.answers ? (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Check className="h-[17px] w-[17px] text-secondary" strokeWidth={2.4} aria-hidden="true" />{CH.yes}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-ink-secondary"><VolumeX className="h-[17px] w-[17px]" strokeWidth={2} aria-hidden="true" />{CH.no}</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </DataTable>
          </>
        )}
        <Card className="px-5 py-4">
          <Note icon={<RouteIcon className="h-4 w-4" strokeWidth={2} />}>{CH.routingNote}</Note>
          <Note icon={<Info className="h-4 w-4" strokeWidth={2} />} className="mt-3">{CH.routingNone}</Note>
        </Card>
      </div>
      {c.listingsTruncated && <p className="mt-3 font-sans text-[14px] text-ink-secondary">{CH.listingsTruncated}</p>}
    </>
  )
}

// --- Horario y traspaso (w-ch-hours), read-only -----------------------------------------

function Hours({ c }: { c: Channels }) {
  const people = withAsistente(c)
  return (
    <>
      <SubHead back={CH.wa} backTo={CANALES.whatsapp} title={CH.hours} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="flex flex-col gap-4">
          <Card className="flex items-center gap-3.5 px-5 py-4">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green-soft"><Clock className="h-5 w-5 text-secondary" strokeWidth={1.8} /></span>
            <div>
              <p className="font-sans text-[16px] font-medium leading-6 text-ink">{CH.answersAnytime}</p>
              <p className="font-sans text-[15px] leading-5 text-ink-secondary">{CH.answersAnytimeLine}</p>
            </div>
          </Card>
          <Card label={CH.noticesTitle} className="px-5 pb-2 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-sans text-[16px] font-medium leading-6 text-ink">{CH.noticesTitle}</h2>
              <span className="font-sans text-[14px] text-ink-secondary">{CH.noticesSub}</span>
            </div>
            {people.length === 0 ? (
              <p className="py-3 font-sans text-[15px] text-ink-secondary">{CH.noOneWithAsistente}</p>
            ) : people.map((m) => (
              <div key={m.uid} className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border py-2.5">
                <Person name={m.name} photoKey={m.photoKey} size={30} />
                <span className="min-w-[140px] font-sans text-[15px] font-medium text-ink">{m.name}</span>
                <span className="flex-1 font-sans text-[15px] text-ink">{quietLine(m.quietHours)}</span>
              </div>
            ))}
          </Card>
        </div>
        <Card label={CH.handTitle} className="px-5 pb-2 pt-4">
          <h2 className="font-sans text-[16px] font-medium leading-6 text-ink">{CH.handTitle}</h2>
          <ul>
            {CH.handCases.map((t) => (
              <li key={t} className="mt-2 flex items-center gap-3 border-t border-border py-2.5 font-sans text-[15px] text-ink">
                <Check className="h-[18px] w-[18px] shrink-0 text-secondary" strokeWidth={2.4} aria-hidden="true" />{t}
              </li>
            ))}
          </ul>
          <Note icon={<VolumeX className="h-4 w-4" strokeWidth={2} />} className="border-t border-border py-3">{CH.handAfter}</Note>
        </Card>
      </div>
    </>
  )
}

// --- Uso y fallas (w-ch-usage, w-ch-fail) -------------------------------------------------

function Usage({ c }: { c: Channels }) {
  const people = withAsistente(c)
  const total = failuresTotal(c)
  const unread = people.filter((m) => m.failures === null)
  const name = new Map(c.members.map((m) => [m.uid, m.name]))
  return (
    <>
      <SubHead back={CH.wa} backTo={CANALES.whatsapp} title={CH.usage} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-card bg-white px-5 py-4 shadow-card">
          <p className="font-serif text-[32px] font-normal leading-10 text-ink">{fmt(messagesTotal(c))}</p>
          <p className="mt-0.5 font-sans text-[15px] font-medium leading-5 text-ink">{CH.msgsMonth}</p>
        </div>
        <div className="rounded-card bg-white px-5 py-4 shadow-card">
          <p className="font-serif text-[32px] font-normal leading-10 text-ink">{total === null ? '—' : total}</p>
          <p className="mt-0.5 font-sans text-[15px] font-medium leading-5 text-ink">{CH.failsMonth}</p>
        </div>
      </div>
      <div className="mt-4">
        <PhoneList label={CH.colAsistenteMsgs}>
          {people.map((m) => (
            <li key={m.uid} className={`${PHONE_ITEM} items-center`}>
              <Person name={m.name} photoKey={m.photoKey} size={32} />
              <div className="min-w-0 flex-1 font-sans text-[15px] leading-5 text-ink">
                <p className="font-medium">{m.name}</p>
                <p className="text-[14.5px] text-ink-secondary">{[msgsLine(m) ?? '—', failsWord(m.failures) ?? 'fallas: —'].join(' · ')}</p>
              </div>
            </li>
          ))}
        </PhoneList>
        <DataTable label={CH.colAsistenteMsgs} className="hidden md:block [&_table]:min-w-[440px]" columns={[CH.colAsesor, CH.colAsistenteMsgs, CH.colFailures]}>
          {people.map((m) => (
            <tr key={m.uid} aria-label={m.name} className="h-16 border-b border-border last:border-b-0 [&>td]:px-3 [&>td]:align-middle">
              <td><span className="flex items-center gap-2.5"><Person name={m.name} photoKey={m.photoKey} size={30} /><span className="whitespace-nowrap font-medium">{m.name}</span></span></td>
              <td>{m.messages ? <CapBar count={m.messages.count} cap={m.messages.cap} /> : dash}</td>
              <td className="font-medium">{m.failures === null ? dash : m.failures}</td>
            </tr>
          ))}
        </DataTable>
      </div>
      <Note icon={<Sparkles className="h-4 w-4" strokeWidth={2} />} className="mt-3">{CH.capNote}</Note>
      <Note icon={<Clock className="h-4 w-4" strokeWidth={2} />} className="mt-2">{CH.windowNote}</Note>

      <section role="region" aria-label={CH.failsTitle} className="mt-6">
        <h2 className="mb-3 font-sans text-[17px] font-medium leading-6 text-ink">{CH.failsTitle}</h2>
        {unread.map((m) => <p key={m.uid} className="mb-2 font-sans text-[14.5px] text-error-strong">{CH.failsUnread(firstName(m.name))}</p>)}
        {c.failures.length === 0 ? (
          unread.length ? null : <p className="rounded-card bg-white px-5 py-4 font-sans text-[15px] text-ink shadow-card">{CH.noFails}</p>
        ) : (
          // UI r1: a list, not a table — the sentence column was cut at 768 and below.
          <ul aria-label={CH.failsTitle} className="overflow-hidden rounded-card bg-white shadow-card">
            {c.failures.map((f, i) => (
              <li key={`${f.uid}-${f.at.getTime()}-${i}`} className="flex gap-3.5 border-b border-border px-5 py-3.5 last:border-b-0">
                <span aria-hidden="true" className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted"><MessageCircle className="h-[18px] w-[18px] text-ink-secondary" strokeWidth={1.8} /></span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap gap-x-2 font-sans text-[15px] leading-5">
                    <span className="font-medium text-ink">{name.get(f.uid) ?? COPY.noName}</span>
                    <span className="text-ink-secondary">{`WhatsApp · ${whenLine(f.at)}`}</span>
                  </p>
                  <p className="mt-1 font-sans text-[15px] leading-5 text-ink">{failureLine(f.kind, name.get(f.uid) ?? COPY.noName)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {c.failures.length >= 50 && <p className="mt-2 font-sans text-[14px] text-ink-secondary">{CH.failsMore}</p>}
        <div className="mt-3 flex flex-col gap-2">
          <Note icon={<Lock className="h-4 w-4" strokeWidth={2} />}>{CH.failsPrivate}</Note>
        </div>
      </section>
    </>
  )
}
