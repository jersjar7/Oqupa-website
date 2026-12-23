// ASI-13 — Conversaciones on oqupa.com (boards w-ai-inbox, w-ai-escalated,
// w-ai-takeover, w-ai-takeover-24h, b-ai-inboxrow, b-ai-takeover): the
// asesor's own WhatsApp chats with buyers — there is no switch to a
// teammate's chats — newest first, with Te necesitan and Respondes tú, and
// Oqupa's read-only copy of one chat with the bar that says who answers.
// There is no reply box anywhere (DEC-5): chats happen only in his WhatsApp.
// The app's ASI-07 words and rules (spec 06 §16.11). Behind the `asistente`
// server switch, for asesores; the server checks her plan. Nothing new on
// the server.
//
// From 1024 px the list and the open chat sit side by side (the newest chat
// opens when none is chosen); below, they are two screens, like the phone.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Ban, Hand, MessagesSquare, Sparkles, User } from 'lucide-react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useAuthStore } from '@/stores/authStore'
import { EmptyState, PageSkeleton, ToastProvider } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useIsDesktop, useMediaQuery } from '@/hooks/useMediaQuery'
import { ASISTENTE_SWITCH } from '@/app/features/asistenteReportes/reportesWords'
import { isGone, LOAD_ERROR, readSettings } from '@/app/features/asistenteSetup/setupService'
import { readUsage } from '@/app/features/asistenteMine/mineService'
import { COPY as MINE, statusOf, type Status } from '@/app/features/asistenteMine/mineWords'
import AsistenteTabs, { TABS_TITLE } from '@/app/features/asistenteMine/components/AsistenteTabs'
import { readChats, readLatestMessages } from './conversationsService'
import {
  aiDraftChip, buildList, COPY, EMPTY, filterLabel, filterRows, messageList, needsHim, rowLine, whenLabel,
  type ConvFilter, type ConvRow, type ConvState,
} from './conversationsWords'
import ChatPane from './components/ChatPane'
import Initials from './components/Initials'

export const CONVERSATIONS_PATH = '/app/asistente/conversaciones'
const PAGE = 'w-full max-w-[1120px] px-4 py-6 sm:px-6'
const FILTERS: ConvFilter[] = ['all', 'needs', 'mine']

export default function ConversacionesPage() {
  const on = useCapabilitySwitchState(ASISTENTE_SWITCH)
  const asesor = useAuthStore((s) => !!s.user?.isVerifiedRealtor)
  if (on === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (!on || !asesor) return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <Inbox />
    </ToastProvider>
  )
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'gone' } | { kind: 'notSetUp' } | { kind: 'ready' }

/** Who answers, under the row's line: Hoy's words; only a waiting chat is yellow. */
function RowState({ state, drafts, aiDraft }: { state: ConvState; drafts: boolean; aiDraft?: string | null }) {
  const text = aiDraft != null ? aiDraftChip(aiDraft) : rowLine(state, drafts)
  if (aiDraft != null) {
    // IA-36: his own AI left a draft here: the warn chip, in place of who answers.
    return (
      <span data-testid="ai-draft-chip" className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-yellow-soft px-2.5 py-1 font-sans text-[14px] font-medium leading-5 text-ink">
        <Sparkles aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} />
        <span className="truncate">{text}</span>
      </span>
    )
  }
  if (needsHim(state)) {
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-yellow-soft px-2.5 py-1 font-sans text-[14px] font-medium leading-5 text-ink">
        <Hand aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} />
        <span className="truncate">{text}</span>
      </span>
    )
  }
  const Icon = state === 'blocked' ? Ban : state === 'hers' || state === 'simulated' ? Sparkles : User
  const tone = state === 'hers' || state === 'simulated' ? 'text-green-d' : 'text-ink-secondary'
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 font-sans text-[14px] font-medium leading-5 ${tone}`}>
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} />
      <span className="truncate">{text}</span>
    </span>
  )
}

function Row({ row, drafts, selected, to, nowMs }: { row: ConvRow; drafts: boolean; selected: boolean; to: string; nowMs: number }) {
  // The open chat's row is kept in view in the list beside it (UI review r2).
  const ref = useRef<HTMLAnchorElement>(null)
  useEffect(() => { if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' }) }, [selected])
  return (
    <li>
      <Link
        ref={ref}
        to={to}
        aria-current={selected ? 'true' : undefined}
        className={`flex items-start gap-3 rounded-[14px] border-l-[3px] px-3 py-3 transition-colors ${FOCUS_RING} ${
          selected ? 'border-secondary bg-green-soft' : 'border-transparent hover:bg-surface-muted'
        }`}
      >
        <Initials name={row.name} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span data-testid="conv-name" className="truncate font-sans text-[16px] font-medium leading-6 text-ink">{row.name}</span>
            <span className="shrink-0 font-sans text-[13px] leading-5 text-ink-tertiary">{whenLabel(row.at, nowMs)}</span>
          </span>
          {row.preview && <span className="block truncate font-sans text-[15px] leading-[22px] text-ink-secondary">{row.preview}</span>}
          <span className="mt-1.5 flex"><RowState state={row.state} drafts={drafts} aiDraft={row.aiDraft} /></span>
        </span>
      </Link>
    </li>
  )
}

function Inbox() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const navigate = useNavigate()
  const { convId } = useParams<{ convId?: string }>()
  const [params, setParams] = useSearchParams()
  const filter: ConvFilter = FILTERS.includes(params.get('f') as ConvFilter) ? (params.get('f') as ConvFilter) : 'all'
  // From 1024 px the list and the chat side by side; below, two screens.
  const split = useMediaQuery('(min-width: 1024px)')
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [status, setStatus] = useState<Status | null>(null)
  const [rows, setRows] = useState<ConvRow[] | null>(null)
  const [listFailed, setListFailed] = useState(false)
  const [previews, setPreviews] = useState<Record<string, string | null>>({})
  const seq = useRef(0)
  // A quiet read is quiet only once the page has loaded (hostile review r1: never a skeleton forever).
  const loaded = useRef(false)
  const lastRead = useRef(0)
  useToastLift(useIsDesktop() ? 0 : 64)
  useSetPageMeta({ title: TABS_TITLE })

  /** `quiet`: read again behind what is on screen; a failure keeps it. */
  const read = useCallback(async (quiet = false) => {
    if (!uid) return
    if (quiet && !loaded.current) return
    const mine = ++seq.current
    lastRead.current = Date.now()
    if (!quiet) { loaded.current = false; setLoad({ kind: 'loading' }) }
    try {
      const out = await readSettings(uid)
      if (mine !== seq.current) return
      if (!out.ok && isGone(out.code)) { setLoad({ kind: 'gone' }); return }
      if (out.ok && !out.settings.setupCompleted) { setLoad({ kind: 'notSetUp' }); return }
      const now = Date.now()
      const [usage, docs] = await Promise.all([readUsage(uid, now), readChats(uid).catch(() => null)])
      if (mine !== seq.current) return
      // Her state unknown (a read that failed) reads as answering, as the app's Hoy does.
      const st = out.ok ? statusOf(out.settings, usage) : null
      setStatus(st)
      loaded.current = true
      setLoad({ kind: 'ready' })
      if (!docs) { setListFailed(true); return }
      setListFailed(false)
      const list = buildList(docs, { now, herStopped: st === 'paused' || st === 'capped' })
      setRows(list)
      // The line each buyer last read (her unsent replies never count).
      const lines: Record<string, string | null> = {}
      await Promise.all(list.map((r) => readLatestMessages(r.id).then((m) => {
        const shown = messageList(m)
        lines[r.id] = shown.length ? shown[shown.length - 1]!.preview : null
      }).catch(() => {})))
      if (mine === seq.current) setPreviews(lines)
    } catch {
      // A quiet read that fails keeps what is on screen — unless nothing is (hostile review r2).
      if (mine === seq.current && (!quiet || !loaded.current)) setLoad({ kind: 'error', message: LOAD_ERROR })
    }
  }, [uid])
  useEffect(() => { void read() }, [read])

  // Back on the tab (from WhatsApp): who answers may have changed.
  useEffect(() => {
    // At most once in 15 seconds: each read is up to a hundred chats (hostile review r1).
    const visible = () => { if (document.visibilityState === 'visible' && Date.now() - lastRead.current > 15_000) void read(true) }
    document.addEventListener('visibilitychange', visible)
    return () => document.removeEventListener('visibilitychange', visible)
  }, [read])

  // Wide, with no chat in the address: the newest is opened and pinned there.
  const firstId = split && !convId && load.kind === 'ready' ? filterRows(rows ?? [], filter)[0]?.id ?? null : null
  useEffect(() => {
    if (firstId) navigate(`${CONVERSATIONS_PATH}/${encodeURIComponent(firstId)}${filter === 'all' ? '' : `?f=${filter}`}`, { replace: true })
  }, [firstId, filter, navigate])

  const all = useMemo(() => (rows ?? []).map((r) => ({ ...r, preview: previews[r.id] ?? r.preview ?? null })), [rows, previews])
  const shown = filterRows(all, filter)
  const drafts = status === 'drafts'
  const setFilter = (f: ConvFilter) => {
    if (f === filter) return
    // Wide: a filter opens its own newest chat (the address loses the chat chosen before).
    if (split && convId) { navigate(`${CONVERSATIONS_PATH}${f === 'all' ? '' : `?f=${f}`}`, { replace: true }); return }
    const next = new URLSearchParams(params)
    if (f === 'all') next.delete('f'); else next.set('f', f)
    setParams(next, { replace: true })
  }
  const hrefOf = (id: string) => `${CONVERSATIONS_PATH}/${encodeURIComponent(id)}${filter === 'all' ? '' : `?f=${filter}`}`
  const backHref = `${CONVERSATIONS_PATH}${filter === 'all' ? '' : `?f=${filter}`}`

  if (!uid || load.kind === 'loading') return <div className={PAGE}><AsistenteTabs className="mb-5" /><PageSkeleton rows={4} /></div>
  if (load.kind === 'gone') return <Navigate to="/app" replace />
  if (load.kind === 'error') {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" />
        <EmptyState className="py-16" tone="muted" icon={<MessagesSquare className="h-[26px] w-[26px]" strokeWidth={2} />} title={load.message}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      </div>
    )
  }
  if (load.kind === 'notSetUp') {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" />
        <EmptyState className="py-16" icon={<Sparkles className="h-[26px] w-[26px]" strokeWidth={2} />} title={MINE.notSetUpTitle} line={MINE.notSetUpLine}
          action={{ label: MINE.setUp, onClick: () => navigate('/app/asistente/configurar') }} />
      </div>
    )
  }

  const nowMs = Date.now()
  // Wide: the chat chosen, or the newest of this filter (pinned in the address below, so a read
  // that reorders the list never swaps the open chat — hostile review r1). Narrow: only when chosen.
  const openId = convId ?? (split ? shown[0]?.id ?? null : null)
  const chatOnly = !split && !!convId

  const list = (
    <section aria-labelledby="conv-list-title" className="flex min-h-0 flex-col rounded-card bg-white shadow-card lg:h-full">
      <div className="px-4 pt-4 sm:px-5">
        <h2 id="conv-list-title" className="font-sans text-[17px] font-medium leading-6 text-ink">{COPY.listLabel}</h2>
        <div role="group" aria-label={COPY.filtersLabel} className="mt-3 flex flex-wrap gap-1.5 pb-3">
          {FILTERS.map((f) => {
            const on = f === filter
            return (
              <button key={f} type="button" aria-pressed={on} onClick={() => setFilter(f)}
                className={`inline-flex h-11 cursor-pointer items-center rounded-full px-3 font-sans text-[15px] font-medium leading-none transition-colors ${FOCUS_RING} ${
                  on ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted'
                }`}>
                {filterLabel(f, filterRows(all, f).length)}
              </button>
            )
          })}
        </div>
      </div>
      {listFailed && !rows ? (
        <EmptyState className="py-12" tone="muted" icon={<MessagesSquare className="h-[26px] w-[26px]" strokeWidth={2} />} title={COPY.loadFailed}
          action={{ label: COPY.retry, variant: 'outline', onClick: () => void read() }} />
      ) : shown.length === 0 ? (
        <EmptyState className="px-4 py-12" icon={<MessagesSquare className="h-[26px] w-[26px]" strokeWidth={2} />} title={EMPTY[filter].title} line={EMPTY[filter].line}
          action={filter === 'all' ? undefined : { label: COPY.seeAll, variant: 'outline', onClick: () => setFilter('all') }} />
      ) : (
        <ul aria-label={COPY.listLabel} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3">
          {shown.map((r) => <Row key={r.id} row={r} drafts={drafts} selected={r.id === openId && split} to={hrefOf(r.id)} nowMs={nowMs} />)}
        </ul>
      )}
    </section>
  )

  const chat = openId ? (
    <ChatPane key={openId} uid={uid} convId={openId} status={status} backHref={split ? null : backHref} onChanged={() => void read(true)} />
  ) : null

  if (!split) {
    return (
      <div className={PAGE}>
        {chatOnly ? chat : (<><AsistenteTabs className="mb-5" />{list}</>)}
      </div>
    )
  }
  return (
    <div className={`${PAGE} flex h-full min-h-[640px] flex-col`}>
      <AsistenteTabs className="mb-5" />
      <div className="grid min-h-0 flex-1 grid-cols-[340px_1fr] xl:grid-cols-[400px_1fr] gap-5">
        {list}
        {chat ?? <div className="rounded-card bg-white shadow-card" />}
      </div>
    </div>
  )
}
