// ASI-13 — one chat (boards w-ai-inbox, w-ai-escalated, w-ai-takeover,
// w-ai-takeover-24h, b-ai-takeover): Oqupa's copy, read only, and the one
// bar that says who answers and the one thing to do. There is no reply box
// and no «Responder yo» (DEC-5): ABRIR EN WHATSAPP opens his own WhatsApp
// Business at this chat. The app's ASI-07 bar, state for state.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Ban, CalendarDays, Check, ChevronRight, CircleAlert, Clock, Lock, FlaskConical, Flag, Hand, MessageCircle, MoreHorizontal, PauseCircle, Sparkles, User, VolumeX,
} from 'lucide-react'
import { EmptyState, Menu, Modal, PageSkeleton, useToast, Button } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import type { MenuEntry } from '@/app/components/ui/Menu'
import { FOCUS_RING } from '@/app/components/ui/states'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import type { Status } from '@/app/features/asistenteMine/mineWords'
import { discardAiDraft, handback, readAiDraft, readChat, readLeftNotices, readMessages, replyWindow, reportReply, setBlocked, claimAiDraft, type AiDraft } from '../conversationsService'
import {
  aiDraftPointer, clock, COPY, convState, handbackId, isBlocked, isSimulated, lastWrote, latestNotice, maskedPhone, quietPillBefore, REPORT_REASONS,
  whatsappUrl, windowOpen, wroteLabel, chatName, mediaLabel, messageList,
  type ConvMessage, type ConvState, type Doc, type LeftNotice,
} from '../conversationsWords'
import Initials from './Initials'

/** How long Deshacer stays after SÍ, QUE SIGA (the app's 5 seconds). */
export const UNDO_MS = 5000

const BTN = `inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-[22px] font-sans text-button font-bold uppercase tracking-[1px] whitespace-nowrap transition-colors ${FOCUS_RING}`
const FILLED = 'bg-secondary text-white hover:bg-green-d'
const OUTLINE = 'bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft'

/** ABRIR EN WHATSAPP: a link to his WhatsApp at this chat, in a new tab. */
function OpenWhatsapp({ url, filled, busy }: { url: string | null; filled: boolean; busy: boolean }) {
  // No number (or an action on its way): shown, not usable — as the app's disabled button.
  if (!url || busy) {
    return (
      <span role="link" aria-disabled="true" className={`${BTN} cursor-not-allowed bg-surface-strong text-ink-tertiary`}>
        <WhatsAppGlyph size={20} />
        {COPY.openWhatsapp}
      </span>
    )
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={`${BTN} ${filled ? FILLED : OUTLINE}`}>
      <WhatsAppGlyph size={20} />
      {COPY.openWhatsapp}
    </a>
  )
}

/** A window opened inside his click (pop-up blockers), pointed at WhatsApp once the server answers. */
function openPending(): Window | null {
  try { return window.open('', '_blank') } catch { return null }
}
/** False when no tab could be opened (he closed it early, or the browser blocked it). */
function sendTo(w: Window | null, url: string): boolean {
  if (w && !w.closed) {
    try { w.opener = null } catch { /* cross-origin already */ }
    w.location.href = url
    return true
  }
  // Without the `noopener` feature: with it, browsers return null even when the tab opened (hostile review r2).
  const opened = window.open(url, '_blank')
  if (!opened) return false
  try { opened.opener = null } catch { /* already cut */ }
  return true
}

type Tile = { icon: ReactNode; fill: string }
const TILES: Record<'her' | 'hand' | 'person' | 'clock' | 'clockYellow' | 'pause' | 'ban' | 'test', Tile> = {
  her: { icon: <Sparkles className="h-5 w-5 text-white" strokeWidth={2} />, fill: 'bg-secondary' },
  hand: { icon: <Hand className="h-5 w-5 text-ink" strokeWidth={2} />, fill: 'bg-yellow-soft' },
  person: { icon: <User className="h-5 w-5 text-ink" strokeWidth={2} />, fill: 'bg-surface-muted' },
  clock: { icon: <Clock className="h-5 w-5 text-ink" strokeWidth={2} />, fill: 'bg-surface-muted' },
  clockYellow: { icon: <Clock className="h-5 w-5 text-ink" strokeWidth={2} />, fill: 'bg-yellow-soft' },
  pause: { icon: <PauseCircle className="h-5 w-5 text-ink" strokeWidth={2} />, fill: 'bg-surface-muted' },
  ban: { icon: <Ban className="h-5 w-5 text-error-strong" strokeWidth={2} />, fill: 'bg-red-soft' },
  test: { icon: <FlaskConical className="h-5 w-5 text-ink-secondary" strokeWidth={2} />, fill: 'bg-surface-muted' },
}

function Head({ tile, title, line, trailing }: { tile: Tile; title: string; line: string; trailing?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[12px] ${tile.fill}`}>{tile.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-[16px] font-medium leading-6 text-ink">{title}</span>
        <span className="block font-sans text-[15px] leading-[22px] text-ink-secondary">{line}</span>
      </span>
      {trailing}
    </div>
  )
}

interface BarProps {
  who: ConvState
  drafts: boolean
  url: string | null
  busy: boolean
  resuming: boolean
  onYes: () => void
  onUndo: () => void
  onIReply: () => void
  onSend: () => void
}

/** The bar under the copy (board b-ai-takeover): who answers, and the one thing to do. */
function Bar({ who, drafts, url, busy, resuming, onYes, onUndo, onIReply, onSend }: BarProps) {
  const wa = (filled: boolean) => <OpenWhatsapp url={url} filled={filled} busy={busy} />
  const yes = (filled: boolean) => (
    <Button variant={filled ? 'main' : 'outline'} className="w-full" isLoading={busy} onClick={onYes}>{COPY.yesContinue}</Button>
  )
  let head: ReactNode
  let action: ReactNode = null
  if (resuming) {
    return (
      <div className="space-y-3">
        <Head tile={TILES.her} title={COPY.resumed} line={COPY.resumedLine}
          trailing={busy ? null : (
            <button type="button" onClick={onUndo} className={`inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-3 font-sans text-[16px] font-bold text-secondary hover:bg-green-soft ${FOCUS_RING}`}>
              {COPY.undo}
            </button>
          )} />
        {!busy && (
          <div aria-hidden="true" className="h-[3px] overflow-hidden rounded-full bg-green-soft">
            <div className="h-full origin-left rounded-full bg-secondary" style={{ animation: `conv-undo ${UNDO_MS}ms linear forwards` }} />
          </div>
        )}
        <style>{'@keyframes conv-undo{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
      </div>
    )
  }
  switch (who) {
    case 'simulated':
      head = <Head tile={TILES.test} title={COPY.simulatedTitle} line={COPY.simulatedLine} />
      break
    case 'blocked':
      head = <Head tile={TILES.ban} title={COPY.blockedTitle} line={COPY.blockedLine} />
      action = url ? wa(false) : null
      break
    case 'needsYou':
      head = <Head tile={TILES.hand} title={COPY.needsTitle} line={COPY.needsLine} />
      action = wa(true)
      break
    case 'wroteAgain':
      head = <Head tile={TILES.hand} title={COPY.againTitle} line={COPY.againLine} />
      action = (
        <>
          {yes(true)}
          <Button variant="outline" className="w-full" disabled={busy} onClick={onIReply}>
            <WhatsAppGlyph size={20} />{COPY.iReply}
          </Button>
        </>
      )
      break
    case 'leftForYou':
      head = <Head tile={TILES.clockYellow} title={COPY.leftTitle} line={COPY.leftLine} />
      action = (
        <Button variant="main" className="w-full" isLoading={busy} onClick={onSend}>
          <WhatsAppGlyph size={20} />{COPY.sendByWhatsapp}
        </Button>
      )
      break
    case 'windowClosed':
      head = <Head tile={TILES.clock} title={COPY.leftTitle} line={COPY.closedLine} />
      action = wa(true)
      break
    case 'herPaused':
      head = <Head tile={TILES.pause} title={COPY.pausedTitle} line={COPY.pausedLine} />
      action = wa(true)
      break
    case 'mine':
      // He chose to answer: his WhatsApp is the main action, SÍ the second.
      head = <Head tile={TILES.person} title={COPY.mineTitle} line={COPY.mineLine} />
      action = <>{wa(true)}{yes(false)}</>
      break
    default:
      head = <Head tile={TILES.her} title={drafts ? COPY.draftsTitle : COPY.hersTitle} line={drafts ? COPY.draftsLine : COPY.hersLine} />
      action = wa(false)
  }
  return (
    <div className="space-y-3">
      {head}
      {action && <div className="flex flex-col gap-2.5 sm:flex-row-reverse sm:justify-start sm:*:w-auto sm:*:min-w-[220px]">{action}</div>}
    </div>
  )
}

function Bubble({ m, onReport }: { m: ConvMessage; onReport?: () => void }) {
  const textId = `conv-msg-${m.id}`
  const buyer = m.author === 'buyer'
  const hers = m.author === 'asistente'
  const fill = buyer ? 'bg-white inset-ring-1 inset-ring-border' : hers ? 'bg-green-soft' : 'bg-surface-muted'
  return (
    <div className={`group flex items-end gap-1.5 ${buyer ? 'justify-start' : 'justify-end'}`}>
      {onReport && (
        // On a computer it shows on hover or focus; on a touch screen it is always there.
        // Invisible means not clickable either (hostile review r1); it names the reply it reports.
        <button type="button" aria-label={COPY.report} aria-describedby={textId} title={COPY.report} onClick={onReport}
          className={`pointer-events-none inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-tertiary opacity-0 transition-opacity hover:bg-surface-muted hover:text-ink focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100 ${FOCUS_RING}`}>
          <Flag aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
      )}
      <div id={textId} className={`max-w-[80%] rounded-[16px] px-3.5 pb-2 pt-2.5 ${fill}`}>
        {hers && (
          <span className="mb-1 flex items-center gap-1.5 font-sans text-[14px] font-medium leading-5 text-green-d">
            <Sparkles aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={2} />{COPY.her}
          </span>
        )}
        {m.author === 'asesor' && <span className="mb-1 block font-sans text-[14px] font-medium leading-5 text-ink">{COPY.you}</span>}
        {m.type !== 'text' && (
          <span className="mb-0.5 flex items-center gap-1.5 font-sans text-[14px] font-medium leading-5 text-ink-secondary">
            {mediaLabel(m.type)}
          </span>
        )}
        {m.text && m.text !== mediaLabel(m.type) && <p className="whitespace-pre-wrap break-words font-sans text-[16px] leading-6 text-ink">{m.text}</p>}
        {(m.author === 'asesor' || m.history) && (
          <span className="mt-1 block font-sans text-[13px] leading-5 text-ink-secondary">{m.history ? COPY.fromHistory : COPY.fromYourWhatsapp}</span>
        )}
        {m.at != null && <span className="mt-0.5 block text-right font-sans text-[12px] leading-4 text-ink-tertiary">{clock(m.at)}</span>}
      </div>
    </div>
  )
}

/** IA-36 (board w-ch-ai-draft): what his own AI prepared, and the permission he gave it. Oqupa never sends it (DEC-5). */
function DraftCards({ draft, busy, onUse, onDiscard }: { draft: AiDraft; busy: boolean; onUse: () => void; onDiscard: () => void }) {
  return (
    <aside aria-label={COPY.aiDraftTitle(draft.provider)} data-testid="ai-draft" className="space-y-4">
      <section className="rounded-card bg-white p-5 shadow-card">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="inline-flex size-[30px] shrink-0 items-center justify-center rounded-full bg-secondary">
            <Sparkles className="h-4 w-4 text-white" strokeWidth={2} />
          </span>
          <h3 className="font-sans text-[16px] font-medium leading-6 text-ink">{COPY.aiDraftTitle(draft.provider)}</h3>
        </div>
        <p data-testid="ai-draft-text" className="mt-2.5 whitespace-pre-wrap break-words rounded-[12px] bg-surface-muted px-3.5 py-3 font-sans text-[15px] leading-6 text-ink">{draft.text}</p>
        <p className="mt-2 flex items-start gap-2 font-sans text-[14px] leading-5 text-ink">
          <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" strokeWidth={2} />
          <span>{COPY.aiDraftWarn(draft.provider)}</span>
        </p>
        <div className="mt-3 flex gap-1.5">
          <Button variant="ghost" className="shrink-0 !px-2" disabled={busy} onClick={onDiscard}>{COPY.aiDraftDiscard}</Button>
          <Button variant="main" className="min-w-0 flex-1 !px-3 whitespace-nowrap" isLoading={busy} onClick={onUse}>{COPY.aiDraftUse}</Button>
        </div>
      </section>
      <section className="rounded-card bg-white px-5 py-2 shadow-card">
        <div className="flex items-start gap-3 border-b border-border py-3">
          <Check aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-secondary" strokeWidth={2.4} />
          <div>
            <p className="font-sans text-[15px] font-medium leading-6 text-ink">{COPY.aiPermitTitle(draft.mode)}</p>
            <p className="font-sans text-[14px] leading-5 text-ink-secondary">{COPY.aiPermitLine(draft.provider)}</p>
          </div>
        </div>
        <div className="flex items-start gap-3 py-3">
          <Lock aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-ink-secondary" strokeWidth={1.8} />
          <div>
            <p className="font-sans text-[15px] font-medium leading-6 text-ink-secondary">{COPY.aiSoloTitle}</p>
            <p className="font-sans text-[14px] leading-5 text-ink-secondary">{COPY.aiSoloLine}</p>
          </div>
        </div>
      </section>
    </aside>
  )
}

function QuietPill() {
  return (
    <div className="flex justify-center">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 font-sans text-[14px] font-medium leading-5 text-green-d inset-ring-1 inset-ring-border">
        <VolumeX aria-hidden="true" className="h-4 w-4" strokeWidth={2} />{COPY.youWroteShe}
      </span>
    </div>
  )
}

function UnsentBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded-[16px] bg-white px-3.5 pb-2.5 pt-2.5 inset-ring-[1.5px] inset-ring-secondary">
        <span className="mb-1 flex items-center gap-1.5 font-sans text-[14px] font-medium leading-5 text-green-d">
          <Clock aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={2} />{COPY.unsent}
        </span>
        <p className="whitespace-pre-wrap break-words font-sans text-[16px] leading-6 text-ink">{text}</p>
      </div>
    </div>
  )
}

function ReportDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (reason: string) => void }) {
  return (
    <Modal isOpen={open} onClose={onClose} title={COPY.reportTitle} placement="sheet">
      <p className="font-sans text-[15px] leading-[22px] text-ink-secondary">{COPY.reportLine}</p>
      <div className="mt-3 divide-y divide-border">
        {REPORT_REASONS.map((r) => (
          <button key={r.value} type="button" onClick={() => onPick(r.value)}
            className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between rounded-[10px] px-1 text-left font-sans text-[16px] font-medium text-ink hover:bg-surface-muted ${FOCUS_RING}`}>
            {r.label}
            <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" strokeWidth={2} />
          </button>
        ))}
      </div>
    </Modal>
  )
}

interface Props {
  uid: string
  convId: string
  status: Status | null
  /** Below 1024 px: the link back to the list. */
  backHref: string | null
  /** Who answers may have changed: the list reads again. */
  onChanged: () => void
}

/** `at`: when it was read — who answers is decided at that moment, as the app does (hostile review r1). */
interface Loaded { chat: Doc; messages: ConvMessage[]; left: LeftNotice | null; at: number }

export default function ChatPane({ uid, convId, status, backHref, onChanged }: Props) {
  const toast = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState<Loaded | null>(null)
  const [draft, setDraft] = useState<AiDraft | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusyState] = useState(false)
  const busyRef = useRef(false)
  const claim = () => { if (busyRef.current) return false; busyRef.current = true; setBusyState(true); return true }
  const release = () => { busyRef.current = false; setBusyState(false) }
  const [resuming, setResuming] = useState(false)
  const [reporting, setReporting] = useState<ConvMessage | null>(null)
  const timer = useRef<number | null>(null)
  const pendingYes = useRef<(() => void) | null>(null)
  const seq = useRef(0)
  const endRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const changed = useRef(onChanged)
  changed.current = onChanged
  // One screen (below 1024 px): a toast sits above the bar, never on its buttons (UI review r1).
  const [lift, setLift] = useState(0)
  useToastLift(lift)
  useLayoutEffect(() => {
    const bar = barRef.current
    if (!backHref || !bar) { setLift(0); return }
    const measure = () => setLift(Math.max(0, Math.round(window.innerHeight - bar.getBoundingClientRect().top - 8)))
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(bar)
    window.addEventListener('resize', measure)
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure) }
  }, [backHref, data])

  const load = useCallback(async () => {
    const mine = ++seq.current
    try {
      const [chat, msgs] = await Promise.all([readChat(convId), readMessages(convId)])
      if (mine !== seq.current) return
      if (!chat) { setFailed(true); return }
      let left: LeftNotice | null = null
      const now = Date.now()
      // Her words left for him: only when she can no longer write (past 24 h).
      if (!isSimulated(chat) && !windowOpen(chat, now)) {
        try {
          left = latestNotice(await readLeftNotices(convId))
          // A notice older than the buyer's last message is about an earlier silence.
          const last = lastWrote(chat)
          if (left && last != null && left.at < last) left = null
        } catch { left = null }
      }
      // IA-36: only a chat that points at a draft (and is not simulated) is asked for it; a failed read leaves the page as it was.
      let ai: AiDraft | null | undefined
      if (!isSimulated(chat) && aiDraftPointer(chat)) {
        try { const r = await readAiDraft(uid, convId); ai = r.ok ? r.draft : undefined } catch { ai = undefined }
      } else ai = null
      if (mine !== seq.current) return
      if (ai !== undefined) setDraft(ai)
      setData({ chat, messages: messageList(msgs), left, at: now })
      setFailed(false)
    } catch {
      if (mine === seq.current) setFailed(true)
    }
  }, [convId, uid])
  useEffect(() => { void load() }, [load])

  // Back from WhatsApp: his message there makes her quiet in this chat.
  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') void load() }
    // Back from the browser's page cache: a yes sent on leaving is no longer waiting (hostile review r1).
    const shown = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      busyRef.current = false
      setBusyState(false)
      setResuming(false)
      void load()
    }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pageshow', shown)
    return () => { document.removeEventListener('visibilitychange', visible); window.removeEventListener('pageshow', shown) }
  }, [load])

  // Newest at the bottom, where a chat ends.
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }) }, [data])

  const herStopped = status === 'paused' || status === 'capped'
  const who: ConvState | null = data ? convState(data.chat, { now: data.at, herStopped, leftNotice: !!data.left }) : null
  const url = data ? whatsappUrl(data.chat) : null
  const currentHandback = data ? handbackId(data.chat) : null

  const commitYes = useCallback(async (wroteAgain: boolean, id: string | null) => {
    pendingYes.current = null
    timer.current = null
    busyRef.current = true
    setBusyState(true)
    const a = await handback(uid, convId, true, wroteAgain ? id : null)
    release()
    setResuming(false)
    if (!a.ok) toast.show({ kind: 'error', message: a.message })
    else if (a.result === 'stale') toast.show({ kind: 'error', message: COPY.stale })
    else if (a.windowClosed) toast.show({ kind: 'done', message: COPY.windowClosedResumed })
    void load()
    onChanged()
  }, [uid, convId, toast, load, onChanged])

  // SÍ, QUE SIGA: Deshacer for 5 seconds, then she is back.
  const yes = () => {
    if (busyRef.current || resuming) return
    const wroteAgain = who === 'wroteAgain'
    const id = currentHandback
    setResuming(true)
    // Sent at once if he leaves in those 5 seconds; the list then reads again (hostile review r2).
    pendingYes.current = () => { void handback(uid, convId, true, wroteAgain ? id : null).then(() => changed.current()) }
    timer.current = window.setTimeout(() => { void commitYes(wroteAgain, id) }, UNDO_MS)
  }
  const undo = () => {
    if (busyRef.current) return
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = null
    pendingYes.current = null
    setResuming(false)
  }
  // Leaving during the 5 seconds keeps his SÍ: it is sent now.
  useEffect(() => {
    const leave = () => {
      if (timer.current != null) window.clearTimeout(timer.current)
      timer.current = null
      const send = pendingYes.current
      pendingYes.current = null
      send?.()
    }
    // Closing or reloading the tab in those 5 seconds: the browser asks first, because a closing page
    // may not finish sending (hostile review r1). Leaving inside Oqupa sends it (the unmount below).
    const ask = (e: BeforeUnloadEvent) => { if (pendingYes.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('pagehide', leave)
    window.addEventListener('beforeunload', ask)
    return () => { window.removeEventListener('pagehide', leave); window.removeEventListener('beforeunload', ask); leave() }
  }, [])

  // RESPONDO YO: the notice is closed, he keeps the chat, his WhatsApp opens at it.
  const iReply = async () => {
    const id = currentHandback
    if (!id) { if (url && !sendTo(null, url)) toast.show({ kind: 'error', message: COPY.failed }); return }
    if (!claim()) return
    const w = openPending()
    const a = await handback(uid, convId, false, id)
    release()
    if (a.ok && a.result === 'stale') {
      w?.close()
      toast.show({ kind: 'error', message: COPY.stale })
    } else {
      const to = (a.ok ? a.whatsappUrl : null) ?? url
      if (!to || !sendTo(w, to)) { w?.close(); toast.show({ kind: 'error', message: COPY.failed }) }
    }
    void load()
    onChanged()
  }

  // ENVIAR POR WHATSAPP: her words, ready in his WhatsApp. He presses send there.
  const send = async () => {
    const left = data?.left
    if (!left) { if (url && !sendTo(null, url)) toast.show({ kind: 'error', message: COPY.failed }); return }
    if (!claim()) return
    const w = openPending()
    const a = await replyWindow(uid, convId, left.id)
    release()
    const to = a.ok ? a.whatsappUrl ?? url : url
    if (!to || !sendTo(w, to)) { w?.close(); toast.show({ kind: 'error', message: COPY.failed }) }
  }

  // USAR BORRADOR: the text, ready in HIS WhatsApp. Oqupa sends nothing; he presses send there.
  const openDraft = async () => {
    if (!draft || !claim()) return
    const w = openPending()
    const a = await claimAiDraft(uid, convId, draft.id)
    release()
    if (!a.ok) { w?.close(); toast.show({ kind: 'error', message: COPY.failed }) }
    else if (a.stale) { w?.close(); toast.show({ kind: 'error', message: COPY.aiDraftGone }); void load() }
    else if (!a.whatsappUrl || !sendTo(w, a.whatsappUrl)) { w?.close(); toast.show({ kind: 'error', message: COPY.failed }) }
    else { void load(); onChanged() }
  }
  const discardDraft = async () => {
    if (!draft || !claim()) return
    const a = await discardAiDraft(uid, convId, draft.id)
    release()
    if (!a.ok) { toast.show({ kind: 'error', message: COPY.failed }); return }
    toast.show({ kind: 'done', message: COPY.aiDraftDiscarded })
    void load()
    onChanged()
  }

  const block = async (on: boolean) => {
    if (!claim()) return
    const a = await setBlocked(uid, convId, on)
    release()
    if (!a.ok) { toast.show({ kind: 'error', message: a.message }); return }
    toast.show(on
      ? { kind: 'done', message: COPY.blocked, action: { label: COPY.undo, onClick: () => { void block(false) } } }
      : { kind: 'done', message: COPY.unblocked })
    void load()
    onChanged()
  }

  const report = async (m: ConvMessage, reason: string) => {
    setReporting(null)
    const a = await reportReply(uid, convId, m.id, reason)
    toast.show(a.ok ? { kind: 'done', message: COPY.reported } : { kind: 'error', message: a.message })
  }

  const back = backHref && (
    <Link to={backHref} className={`mb-3 inline-flex min-h-11 items-center gap-2 rounded-full pr-3 font-sans text-[16px] font-medium text-secondary ${FOCUS_RING}`}>
      <ArrowLeft aria-hidden="true" className="h-5 w-5" strokeWidth={2} />{COPY.back}
    </Link>
  )

  if (!data) {
    return (
      <div className="flex min-h-0 flex-col">
        {back}
        <section className="flex-1 rounded-card bg-white p-5 shadow-card">
          {failed
            ? <EmptyState className="py-12" tone="muted" icon={<MessageCircle className="h-[26px] w-[26px]" strokeWidth={2} />} title={COPY.chatLoadFailed}
                action={{ label: COPY.retry, variant: 'outline', onClick: () => void load() }} />
            : <PageSkeleton rows={3} />}
        </section>
      </div>
    )
  }

  const { chat, messages, left } = data
  const name = chatName(chat)
  const phone = maskedPhone(chat)
  const wrote = lastWrote(chat)
  const sub = [phone, wrote != null ? wroteLabel(wrote, Date.now()) : null].filter(Boolean).join(' · ')
  const pills = quietPillBefore(messages)
  const simulated = isSimulated(chat)
  const blocked = isBlocked(chat)
  const hasVisit = Array.isArray(chat.visitIds) && chat.visitIds.length > 0

  const entries: MenuEntry[] = []
  if (url) entries.push({ id: 'wa', label: COPY.openWhatsapp, description: who === 'hers' ? COPY.openWhatsappDetail : undefined, icon: <MessageCircle className="h-5 w-5" strokeWidth={2} />, onSelect: () => { if (!sendTo(null, url)) toast.show({ kind: 'error', message: COPY.failed }) } })
  if (hasVisit) entries.push({ id: 'visit', label: COPY.seeVisit, icon: <CalendarDays className="h-5 w-5" strokeWidth={2} />, onSelect: () => navigate('/app/visitas') })
  if (!simulated && blocked) entries.push({ id: 'unblock', label: COPY.unblock, description: COPY.unblockDetail, icon: <Ban className="h-5 w-5" strokeWidth={2} />, onSelect: () => { void block(false) } })
  if (!simulated && !blocked) entries.push({ id: 'block', label: COPY.block, description: COPY.blockDetail, tone: 'danger', icon: <Ban className="h-5 w-5" strokeWidth={2} />, onSelect: () => { void block(true) } })

  return (
    <div className={`flex min-h-0 flex-col lg:h-full ${draft ? 'gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_350px] xl:items-start xl:gap-5' : ''}`}>
      <div className="flex min-h-0 flex-1 flex-col xl:h-full">
      {back}
      {/* One screen tall below 1024 px (the topbar, the back link and, on a phone, the tabs taken off): the copy
          scrolls inside and the bar stays at the bottom, as in the app. */}
      <section aria-label={name} className="flex h-[calc(100dvh-264px)] min-h-[440px] flex-col overflow-hidden rounded-card bg-white shadow-card md:h-[calc(100dvh-184px)] lg:h-auto lg:min-h-0 lg:flex-1">
        <header data-testid="conv-head" className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
          <Initials name={name} size={44} />
          <span className="min-w-0 flex-1">
            <h2 className="truncate font-sans text-[18px] font-medium leading-6 text-ink">{name}</h2>
            {sub && <span className="block truncate font-sans text-[14px] leading-5 text-ink-secondary">{sub}</span>}
          </span>
          {entries.length > 0 && (
            <Menu label={COPY.more} align="right" panelClassName="w-[400px] max-w-[calc(100vw-32px)]" entries={entries}
              renderTrigger={({ ref, ...p }) => (
                <button ref={ref} type="button" aria-label={COPY.more} {...p}
                  className={`inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}>
                  <MoreHorizontal aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={2} />
                </button>
              )} />
          )}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto bg-cream px-3 py-4 sm:px-5">
          {/* Newest next to the bar, as a chat reads (UI review r1). */}
          <div className="flex min-h-full flex-col justify-end space-y-2.5">
          {messages.map((m) => (
            <div key={m.id} className="space-y-2.5">
              {pills.has(m.id) && <QuietPill />}
              <Bubble m={m} onReport={m.author === 'asistente' ? () => setReporting(m) : undefined} />
            </div>
          ))}
          {who === 'leftForYou' && left?.text && <UnsentBubble text={left.text} />}
          <div ref={endRef} />
          </div>
        </div>
        {!draft && <div ref={barRef} data-testid="conv-bar" className="border-t border-border bg-white px-4 py-4 sm:px-5">
          {who && (
            <Bar who={who} drafts={status === 'drafts'} url={url} busy={busy} resuming={resuming}
              onYes={yes} onUndo={undo} onIReply={() => void iReply()} onSend={() => void send()} />
          )}
        </div>}
      </section>
      </div>
      {draft && <DraftCards draft={draft} busy={busy} onUse={() => void openDraft()} onDiscard={() => void discardDraft()} />}
      <ReportDialog open={!!reporting} onClose={() => setReporting(null)} onPick={(r) => { if (reporting) void report(reporting, r) }} />
    </div>
  )
}

