// STU-WEB-REQ — «Revisa tu video» (Paso 3 of the storyboard; concept w-z-ea-v-revisa and Z73 w-z-ea-v-revisa-info on a computer,
// m-w-z-ea-v-opciones and Z72 on a phone; states w-sb2-v-sinsaldo, w-sb2-v-pedir, w-sb2-v-comprado, w-sb2-cancelado).
// Nothing is reserved or charged until GENERAR VIDEO. The price is one number, quoted by the server (the video plus any «Mejorar con
// IA» photos chosen at «Revisamos tus fotos»); at GENERAR the server re-reads the price and the balance and this page never trusts its
// own number. A short balance shows the shortfall and COMPRAR CRÉDITOS (the existing Comprar créditos page, then back here with
// everything kept); a member who needs her inmobiliaria's yes sees PEDIR APROBACIÓN.
import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Ban, Check, Info, Lock, RectangleHorizontal, RectangleVertical, Sparkles, Wallet } from 'lucide-react'
import BackLink from '@/app/components/ui/BackLink'
import Button from '@/app/components/ui/Button'
import Checkbox from '@/app/components/ui/Checkbox'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'
import EmptyState, { SkeletonBlock } from '@/app/components/ui/EmptyState'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useAuthStore } from '@/stores/authStore'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { fullSize, profilePhoto, thumbnail } from '@/lib/imageUrl'
import ResultStrip, { usePurchaseView } from '@/app/features/studioCredits/ResultStrip'
import { readCatalog } from '@/app/features/studioCredits/studioCreditsService'
import { draftVideo, generateVideo, quoteVideo, spendRead, type NotifyChannel, type Quote, type VideoOptions } from '../studioVideoApi'
import { ASKED } from '../spend/spendWords'
import type { Presenter } from '../presenter'
import { canChooseShape, type Shape } from '../shape'
import InfoPopover from './InfoPopover'
import { LINE_MAX, lineProblem, priceSplit } from './videoLib'
import { buyPath, loadPicks, rememberRequest, savePicks } from './videoReturn'
import { BEST_MAX, createDraftSaver, draftOf, startPicks, type Picks } from './videoDraft'
import { BACK_CREAR, BESTOF, INFO, OPCIONES as W, refusalWords } from './videoWords'
import { useVideoRequest } from './useVideoRequest'
import { requestResumePath } from '../nav'
import { OpcionesSkeleton } from '../skeletons'
import type { VideoAccess } from './videoAccess'

const PAGE = 'mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'rounded-[20px] bg-white p-4 shadow-light sm:p-5'
export const SPEND_POLL_MS = 5000
const STRIP = 'flex items-center gap-3 rounded-2xl bg-green-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink'

type Money =
  | { kind: 'loading' }
  | { kind: 'ready'; quote: Quote; balance: number | null }
  | { kind: 'short'; credits: number; shortfall: number | null; balance: number | null }
  | { kind: 'error'; message: string }
  /** The video was already started and the server did not name it (an older server): said in ink, never as an alert. */
  | { kind: 'started' }

// «Quién presenta el video» (concept Z58 / Z70 and phone Z56): two pills, the chosen one green, the same as Venta / Alquiler.
function PresenterRow({ value, onChange }: { value: Presenter; onChange: (v: Presenter) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const list: { v: Presenter; label: string }[] = [{ v: 'woman', label: W.woman }, { v: 'man', label: W.man }]
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (i + step + list.length) % list.length
    onChange(list[n]!.v)
    refs.current[n]?.focus()
  }
  return (
    <div className="mt-2 pb-3">
      <p id="estudio-presenta" className="font-sans text-base leading-7 text-ink">{W.presenter}</p>
      <div role="radiogroup" aria-labelledby="estudio-presenta" aria-label={W.presenter} className="mt-2 flex gap-2">
        {list.map((o, i) => {
          const on = o.v === value
          return (
            <button key={o.v} ref={(el) => { refs.current[i] = el }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.v)} onKeyDown={(e) => onKey(e, i)}
              className={`${CHIP} h-11 min-w-[104px] justify-center px-[18px] ${on ? CHIP_ON : `${CHIP_IDLE} inset-ring-[1.5px] inset-ring-separator`} ${FOCUS_RING}`}>{o.label}</button>
          )
        })}
      </div>
    </div>
  )
}

// STU-SHAPE-WEB «Formato» (drawings w-shape-revisa / m-w-shape-revisa): two tiles under the preview, the chosen one green, as Mujer / Hombre.
// A radio group with arrow keys. The audience sits inside the tile on a computer and as one line under the tiles on a phone.
const SHAPES: Shape[] = ['vertical', 'landscape']
function ShapeRow({ value, onChange, className = '' }: { value: Shape; onChange: (v: Shape) => void; className?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (i + step + SHAPES.length) % SHAPES.length
    onChange(SHAPES[n]!)
    refs.current[n]?.focus()
  }
  return (
    <div className={`mt-4 ${className}`}>
      <div role="radiogroup" aria-label={W.shapeLabel} className="grid grid-cols-2 gap-2 sm:gap-3">
        {SHAPES.map((v, i) => {
          const on = v === value
          const t = W.shapeTiles[v]
          const Icon = v === 'vertical' ? RectangleVertical : RectangleHorizontal
          return (
            <button key={v} ref={(el) => { refs.current[i] = el }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(v)} onKeyDown={(e) => onKey(e, i)}
              className={`flex h-12 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-full px-2 text-left font-sans transition-colors sm:h-[60px] sm:justify-start sm:gap-3 sm:px-5 ${on ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-[1.5px] inset-ring-separator hover:bg-green-soft'} ${FOCUS_RING}`}>
              <Icon aria-hidden="true" className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" strokeWidth={1.8} />
              <span className="min-w-0"><span className="block whitespace-nowrap text-sm font-medium leading-5 sm:text-base sm:font-bold">{t.name}</span><span className={`hidden text-sm leading-4 sm:block ${on ? 'text-white/85' : 'text-ink-secondary'}`}>{t.for}</span></span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 font-sans text-sm leading-5 text-ink-secondary sm:hidden">{W.shapeTiles[value].forPhone}</p>
    </div>
  )
}

// STU-QUESTION «¿Qué es lo mejor de esta propiedad?» (drawings-question): a growing box, typed only. The counter shows from 340; at 400 the
// box simply stops (a paste is cut, not refused). The server's check of a phone or a link shows under the box and clears on the next edit.
const BestOf = forwardRef<HTMLTextAreaElement, { value: string; onChange: (v: string) => void; invalid: boolean }>(function BestOf({ value, onChange, invalid }, ref) {
  const inner = useRef<HTMLTextAreaElement | null>(null)
  const grow = () => { const el = inner.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` } }
  useEffect(grow, [value])
  const n = value.length
  const full = n >= BEST_MAX
  return (
    <div className="mt-5 border-t border-separator/50 pt-5 sm:mt-6">
      <p className="font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary sm:hidden">{BESTOF.optional.replace(/[()]/g, '')}</p>
      <label htmlFor="estudio-mejor" className="block font-sans text-lg font-medium leading-6 text-ink sm:text-[19px]">{BESTOF.label} <span className="hidden text-[15px] font-normal text-ink-secondary sm:inline">{BESTOF.optional}</span></label>
      <p id="estudio-mejor-ayuda" className="mt-1 font-sans text-[15px] leading-5 text-ink-secondary">{BESTOF.help}</p>
      <textarea
        id="estudio-mejor"
        ref={(el) => { inner.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el }}
        value={value}
        maxLength={BEST_MAX}
        placeholder={BESTOF.example}
        aria-invalid={invalid || undefined}
        aria-describedby={`estudio-mejor-ayuda${invalid ? ' estudio-mejor-error' : ''}${n >= BESTOF.counterFrom ? ' estudio-mejor-cuenta' : ''}`}
        onChange={(e) => onChange(e.target.value.slice(0, BEST_MAX))}
        className={`mt-3 block min-h-[96px] w-full resize-none overflow-hidden rounded-xl bg-white px-4 py-3 font-sans text-[15.5px] leading-6 text-ink outline-none placeholder:text-ink-tertiary focus:inset-ring-2 sm:min-h-[104px] sm:text-base ${invalid ? 'inset-ring-2 inset-ring-error' : 'inset-ring-[1.5px] inset-ring-separator focus:inset-ring-secondary'}`}
      />
      <div className="mt-1 flex items-start justify-between gap-3">
        <span>{invalid && <ErrorLine id="estudio-mejor-error">{BESTOF.error}</ErrorLine>}</span>
        {n >= BESTOF.counterFrom && (
          <span id="estudio-mejor-cuenta" aria-live="polite" className="shrink-0 text-right font-sans text-xs text-ink-secondary">
            {full && <span className="mr-2 text-ink">{BESTOF.limit}</span>}<span>{n} / {BEST_MAX}</span>
          </span>
        )}
      </div>
    </div>
  )
})

const initials = (name: string): string => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'O'

export default function OpcionesPage({ access }: { access: Extract<VideoAccess, { status: 'on' }> }) {
  const { requestId = '' } = useParams()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const ctx = useMemo(() => ({ accountKey: access.accountKey, uid: access.uid }), [access.accountKey, access.uid])
  const { view, reload } = useVideoRequest(ctx, requestId)
  const user = useAuthStore((s) => s.user)
  const ownPhoto = useOwnPhotoRef(user)
  // «Incluir mi teléfono verificado» is offered only to someone whose phone is verified (Jerson: opt-in, off by default).
  const phoneVerified = user?.isPhoneVerified === true
  const { view: purchase, dismiss } = usePurchaseView(access.accountKey)
  const cancelled = params.get('cancelado') === '1'

  const [picks, setPicks] = useState<Picks | null>(null)
  const [money, setMoney] = useState<Money>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asked, setAsked] = useState(false)
  // STU-SPEND-APPROVAL: after PEDIR APROBACIÓN the page follows the request by itself: approved -> «Creando tu video»; any other end says so.
  const [askedQuote, setAskedQuote] = useState<string | null>(null)
  const [askEnded, setAskEnded] = useState<'rejected' | 'expired' | 'superseded' | 'stale' | null>(null)
  const [bestBad, setBestBad] = useState(false) // the server refused a phone or a link in her answer
  const bestRef = useRef<HTMLTextAreaElement | null>(null)
  const [includedFirst, setIncludedFirst] = useState(false)
  const picksRef = useRef<Picks | null>(null)
  // STU-UX-NAV: «already started» reads the request again ONCE (it then names the video and the page opens it); never a loop.
  const rereadRef = useRef(false)
  const started = (): boolean => { if (rereadRef.current) return false; rereadRef.current = true; reload(); return true }
  picksRef.current = picks

  const request = view.kind === 'ok' ? view.request : null
  const listing = view.kind === 'ok' ? view.listing : null

  // STU-DRAFT: what she picks is kept on her request as she goes (any device, any browser session). Debounced, one save at a time, in
  // order; a failure is silent and the next change sends everything again. The tab copy below stays the instant copy.
  const shapeChoice = canChooseShape(request?.shapes)
  const bestOfAsked = request?.asks?.includes('bestOf') === true
  const who = useMemo(() => ({ phoneVerified, company: !!access.company, shapeChoice, bestOfAsked }), [phoneVerified, access.company, shapeChoice, bestOfAsked])
  const saver = useMemo(() => createDraftSaver(async (payload, at) => {
    const out = await draftVideo(ctx, requestId, payload, at)
    return out.ok ? { ok: true } : { ok: false, code: out.code }
  }), [ctx, requestId])
  useEffect(() => {
    const leave = () => { void saver.flush() }
    const hidden = () => { if (document.visibilityState === 'hidden') leave() }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', leave)
    return () => { document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', leave); leave() } // leaving the page sends what is waiting
  }, [saver])

  useEffect(() => { if (request?.job) saver.close() }, [request?.job, saver]) // the video started: nothing more is kept

  useEffect(() => {
    if (!asked || !askedQuote) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      const out = await spendRead(ctx, askedQuote)
      if (stopped) return
      if (out.ok) {
        const q = out.request
        if (q.state === 'approved' && q.jobId && q.projectId) { nav(`/app/estudio/creando/${encodeURIComponent(q.projectId)}/${encodeURIComponent(q.jobId)}?pedido=${requestId}`, { replace: true }); return }
        if (q.state !== 'pending' && q.state !== 'approved') { setAsked(false); setAskedQuote(null); setAskEnded(q.state); return }
      }
      timer = setTimeout(() => void tick(), SPEND_POLL_MS)
    }
    timer = setTimeout(() => void tick(), SPEND_POLL_MS)
    return () => { stopped = true; if (timer) clearTimeout(timer) }
  }, [asked, askedQuote, ctx, nav, requestId])

  // Her picks start with her newest choice: this tab's copy, or what the server kept (her draft, else a quote's, else the drawn defaults).
  useEffect(() => {
    if (!request || picks) return
    const start = startPicks(loadPicks(requestId), request, who)
    saver.seed(start.confirmed)
    setPicks(start.picks)
    if (start.source === 'tab') saver.schedule(draftOf(start.picks, who), start.picks.at) // a newer copy than the server's: kept there once
  }, [request, picks, requestId, who, saver])
  useEffect(() => { if (picks) savePicks(requestId, picks) }, [picks, requestId])

  // The request must be ready and its photo choice made; otherwise this page is not the place.
  useEffect(() => {
    if (!request || request.job) return
    if (request.state !== 'ready' || !request.analysis || request.analysis.outcome === 'too_few' || (request.analysis.outcome === 'weak' && !['improve_ai', 'continue'].includes(request.choice ?? ''))) nav(`/app/estudio/video/${requestId}`, { replace: true })
  }, [request, requestId, nav])

  const settle = useCallback(async (): Promise<Money> => {
    const out = await quoteVideo(ctx, requestId)
    if (out.ok) return { kind: 'ready', quote: out.quote, balance: out.quote.balanceAtQuote?.available ?? null }
    if (out.code === 'insufficient_credits' && typeof out.credits === 'number') {
      return { kind: 'short', credits: out.credits, shortfall: out.shortfall ?? null, balance: typeof out.shortfall === 'number' ? out.credits - out.shortfall : null }
    }
    if (['choice_needed', 'stale', 'not_ready', 'too_few_photos'].includes(out.code)) { nav(`/app/estudio/video/${requestId}`, { replace: true }); return { kind: 'loading' } }
    // STU-UX-NAV: the video was started (another tab, or Back after GENERAR): read the request again, which then opens that video.
    if (out.code === 'already_started') return started() ? { kind: 'loading' } : { kind: 'started' }
    return { kind: 'error', message: refusalWords(out.code) }
  }, [ctx, requestId, nav, reload])

  const ready = !!request && !!picks && !request.job
  const bought = purchase.kind === 'done'
  useEffect(() => {
    if (!ready) return
    let stopped = false
    void settle().then((m) => { if (!stopped) setMoney(m) })
    return () => { stopped = true }
  }, [ready, settle, bought])
  // «Se usan primero tus créditos incluidos en Negocio»: only said when she has included credits (best effort).
  useEffect(() => {
    let stopped = false
    void readCatalog(access.accountKey).then((r) => { if (!stopped && r.ok && r.balance && r.balance.included > 0) setIncludedFirst(true) }, () => {})
    return () => { stopped = true }
  }, [access.accountKey])

  // STU-UX-NAV: once GENERAR started the video, this address opens it (never a greyed GENERAR with no way to the video).
  if (request?.job) return <Navigate to={requestResumePath(request)} replace />
  // The page's own shape while the request is read (the same skeleton as the shell's and the route's waiting).
  if (view.kind === 'loading' || (view.kind === 'ok' && !picks)) return <OpcionesSkeleton />
  if (view.kind !== 'ok' || !request || !picks) {
    return <div className={PAGE}><BackLink to="/app/estudio">{BACK_CREAR}</BackLink><EmptyState icon="offline" tone="muted" title={W.loadFailed} action={{ label: W.retry, variant: 'outline', onClick: reload }} className="py-16" /></div>
  }

  const lineBad = bestOfAsked ? null : lineProblem(picks.line)
  const canGo = !lineBad && picks.notifyBy.length > 0
  const set = (patch: Partial<Picks>) => {
    const at = Date.now()
    const next = { ...picks, ...patch, at }
    setPicks(next)
    setError(null)
    if ('bestOf' in patch) setBestBad(false)
    saver.schedule(draftOf(next, who), at) // kept on her request shortly after (nothing is sent when it equals what is kept)
  }
  const setOpt = (k: keyof Picks['options'], v: boolean) => set({ options: { ...picks.options, [k]: v } })
  const toggleNotify = (c: NotifyChannel, on: boolean) => set({ notifyBy: (['app', 'email'] as NotifyChannel[]).filter((x) => (x === c ? on : picks.notifyBy.includes(x))) })
  const sent = () => ({ options: { ...picks.options, showPhone: phoneVerified && picks.options.showPhone, presenter: picks.presenter, ...(shapeChoice ? { shape: picks.shape } : {}) } as Partial<VideoOptions>, userLine: picks.line.trim(), ...(bestOfAsked ? { bestOf: picks.bestOf.trim().slice(0, BEST_MAX) } : {}), notifyBy: picks.notifyBy })

  const needsApproval = !!access.company && money.kind === 'ready' && money.balance === null
  const total = money.kind === 'ready' ? money.quote.credits : money.kind === 'short' ? money.credits : null
  const split = total !== null ? priceSplit(total, request) : null
  const balance = money.kind === 'ready' || money.kind === 'short' ? money.balance : null

  async function generate() {
    if (!canGo || money.kind === 'loading') return
    setBusy(true)
    setError(null)
    // What is waiting to be kept is sent and answered FIRST, and nothing is sent after: a late save can never land over GENERAR's picks.
    await saver.hold()
    // The price is quoted again with her picks (the server keeps them on the request); a changed price is shown, never charged blind.
    const q = await quoteVideo(ctx, requestId, sent())
    if (!q.ok) {
      setBusy(false)
      saver.release()
      if (q.code === 'insufficient_credits' && typeof q.credits === 'number') { setMoney({ kind: 'short', credits: q.credits, shortfall: q.shortfall ?? null, balance: typeof q.shortfall === 'number' ? q.credits - q.shortfall : null }); return }
      if (q.code === 'already_started') { if (!started()) setMoney({ kind: 'started' }); return }
      if (q.code === 'best_of_invalid') { setBestBad(true); bestRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); bestRef.current?.focus(); return }
      setError(refusalWords(q.code))
      return
    }
    if (money.kind === 'ready' && q.quote.credits !== money.quote.credits) {
      setBusy(false)
      saver.release()
      setMoney({ kind: 'ready', quote: q.quote, balance: q.quote.balanceAtQuote?.available ?? null })
      setError(W.expired)
      return
    }
    const g = await generateVideo(ctx, q.quote.quoteId, q.quote.credits, `generate-${q.quote.quoteId}`)
    setBusy(false)
    if (!g.ok || 'spendRequest' in g.started) saver.release()
    else saver.close()
    if (!g.ok) {
      if (g.code === 'insufficient_credits' && typeof g.credits === 'number') { setMoney({ kind: 'short', credits: g.credits, shortfall: g.shortfall ?? null, balance: typeof g.shortfall === 'number' ? g.credits - g.shortfall : null }); return }
      if (g.code === 'already_started') { if (!started()) setMoney({ kind: 'started' }); return }
      if (g.code === 'best_of_invalid') { setBestBad(true); bestRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); bestRef.current?.focus(); return }
      setError(refusalWords(g.code))
      return
    }
    if ('spendRequest' in g.started) { setAskEnded(null); setAskedQuote(g.started.quoteId); setAsked(true); return }
    nav(`/app/estudio/creando/${g.started.projectId}/${g.started.jobId}?pedido=${requestId}`, { replace: true, state: { credits: g.started.credits } })
  }
  async function buy() {
    if (!canGo) return
    setBusy(true)
    // Her picks are kept on the server first (a short balance still saves them), then Comprar créditos opens.
    await saver.hold()
    await quoteVideo(ctx, requestId, sent())
    rememberRequest(requestId)
    nav(buyPath(requestId, money.kind === 'short' ? money.shortfall : null))
  }

  const photoRefs = request.photoKeys.slice(0, 3)
  const avatar = ownPhoto
    ? <img src={profilePhoto(ownPhoto)} alt="" className="size-8 rounded-full object-cover" />
    : <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-green-soft font-sans text-xs font-bold text-green-d">{initials(user?.name ?? '')}</span>
  const logo = access.company
    ? (access.company.logoKey ? <img src={thumbnail(access.company.logoKey)} alt="" className="size-8 rounded-lg object-cover" /> : <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg bg-secondary font-sans text-xs font-bold text-white">{initials(access.company.inmName)}</span>)
    : null

  // One row: the tick, the sentence with the «i» on the same line as its last word (never alone on a new line), and, at the far end, her photo or logo.
  const option = (k: keyof Picks['options'], label: string, info: string, end?: React.ReactNode) => {
    const on = picks.options[k]
    const cut = label.lastIndexOf(' ')
    return (
      <li key={k} className="flex items-start gap-2.5 border-b border-separator/50 py-2 last:border-b-0">
        <button type="button" role="checkbox" aria-checked={on} aria-label={label} onClick={() => setOpt(k, !on)} className={`mt-0.5 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-[7px] transition-colors ${on ? 'bg-secondary text-white' : 'bg-white inset-ring-2 inset-ring-separator hover:inset-ring-secondary'} ${FOCUS_RING}`}>{on && <Check aria-hidden="true" className="h-4 w-4" strokeWidth={3} />}</button>
        <span className="min-w-0 flex-1 pt-[1px] font-sans text-base leading-7 text-ink">
          <span className="cursor-pointer" onClick={() => setOpt(k, !on)}>{label.slice(0, cut + 1)}</span>
          <span className="whitespace-nowrap"><span className="cursor-pointer" onClick={() => setOpt(k, !on)}>{label.slice(cut + 1)}</span> <InfoPopover option={label} text={info} /></span>
        </span>
        {end && <span className="shrink-0">{end}</span>}
      </li>
    )
  }

  return (
    <div className={PAGE}>
      <BackLink to="/app/estudio">{BACK_CREAR}</BackLink>
      <h1 className="mt-3 font-serif text-[28px] font-normal leading-9 text-ink">{W.title}</h1>
      <p className="mt-1 hidden font-sans text-sm leading-5 text-ink-secondary sm:block">{W.subtitle}</p>
      {!shapeChoice && <p className="mt-1 font-sans text-sm leading-5 text-ink-secondary sm:hidden">{listing?.title ?? ''} · {W.formatPhone.vertical}</p>}

      <div className="mt-4 flex flex-col gap-3">
        {cancelled && <p role="status" className={STRIP}><Ban aria-hidden="true" className="h-5 w-5 shrink-0" />{W.cancelled}</p>}
        {purchase.kind !== 'none' && <ResultStrip view={purchase} onRetry={() => { dismiss(); void buy() }} />}
        {asked && <p role="status" className={STRIP}><Lock aria-hidden="true" className="h-5 w-5 shrink-0" />{W.askSent}</p>}
        {askEnded && <p role="status" className={STRIP}><Ban aria-hidden="true" className="h-5 w-5 shrink-0" />{ASKED[askEnded]}</p>}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section className={CARD} aria-label={W.title}>
          {/* One preview for both widths: the poster keeps its long side (9:16 or 16:9), the words beside it differ. */}
          <div className="flex gap-4 max-sm:items-center">
            <div data-testid="poster" data-shape={picks.shape} className={`relative shrink-0 overflow-hidden rounded-2xl bg-surface-muted ${picks.shape === 'landscape' ? 'aspect-video w-[120px] sm:w-[180px]' : 'aspect-[9/16] w-[64px] sm:h-[180px] sm:w-[101px]'}`}>
              {photoRefs[0] && <img src={fullSize(photoRefs[0])} alt="" className="size-full object-cover" />}
              <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink/70 px-1.5 py-0.5 font-sans text-[11px] font-medium text-white">{picks.shape === 'landscape' ? '16:9' : '9:16'}</span>
            </div>
            <dl className="hidden min-w-0 flex-1 font-sans text-[15px] sm:block">
              <div className="flex items-center justify-between gap-3 border-b border-separator/50 py-2"><dt className="text-ink-secondary">{W.property}</dt><dd className="truncate font-medium text-ink">{listing?.title ?? '—'}</dd></div>
              <div className={`flex items-center justify-between gap-3 py-2 ${shapeChoice ? '' : 'border-b border-separator/50'}`}><dt className="text-ink-secondary">{W.photos}</dt>
                <dd className="flex items-center gap-2 text-ink">{photoRefs.map((p) => <img key={p} src={thumbnail(p)} alt="" className="size-[26px] rounded-md object-cover" />)}<span>{request.photoCount} {request.photoCount === 1 ? 'foto' : 'fotos'}</span></dd></div>
              {!shapeChoice && <div className="flex items-center justify-between gap-3 py-2"><dt className="text-ink-secondary">{W.format}</dt><dd className="text-right font-medium text-ink">{W.formatValue.vertical}</dd></div>}
            </dl>
            {shapeChoice && (
              <div className="min-w-0 flex-1 font-sans sm:hidden">
                <p className="truncate text-lg font-medium leading-6 text-ink">{listing?.title ?? '—'}</p>
                <p className="text-[15px] leading-5 text-ink-secondary">{request.photoCount} {request.photoCount === 1 ? 'foto' : 'fotos'}</p>
                <p className="mt-1 text-sm leading-5 text-ink">{W.formatPhone[picks.shape][0]!.toUpperCase() + W.formatPhone[picks.shape].slice(1)}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col">
          <p className="order-1 mt-4 hidden items-start sm:flex gap-3 rounded-2xl bg-surface-muted px-4 py-3 font-sans text-[15px] leading-5 text-ink">
            <Sparkles aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-secondary" />
            <span>{W.aiNotice} <Link to="/terms" target="_blank" className={`rounded font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>{W.terms}</Link></span>
          </p>

          {shapeChoice && (
            <>
              <p className="order-4 mt-5 hidden items-baseline gap-6 font-sans text-[15px] sm:order-3 sm:flex"><span className="text-ink-secondary">{W.format}</span><span className="font-medium text-ink">{W.formatValue[picks.shape]}</span></p>
              <ShapeRow className="order-2 sm:order-4" value={picks.shape} onChange={(shape) => set({ shape })} />
            </>
          )}
          {bestOfAsked && <div className="order-3 sm:order-2"><BestOf ref={bestRef} value={picks.bestOf} invalid={bestBad} onChange={(bestOf) => set({ bestOf })} /></div>}
          </div>

          <h2 className="mt-5 font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.include}</h2>
          <PresenterRow value={picks.presenter} onChange={(presenter) => set({ presenter })} />
          <ul className="mt-1">
            {option('profilePhoto', W.profilePhoto, INFO.profilePhoto, avatar)}
            {access.company && option('agencyLogo', W.agencyLogo, INFO.agencyLogo, logo)}
            {phoneVerified && option('showPhone', W.showPhone, INFO.showPhone)}
            {option('aiLabelWholeVideo', W.aiLabel, INFO.aiLabel)}
          </ul>

          {!bestOfAsked && (
            <>
          <label htmlFor="estudio-linea" className="mt-5 block font-sans text-[15px] font-medium text-ink">{W.yourLine} <span className="font-normal text-ink-secondary">{W.optional}</span></label>
          <input
            id="estudio-linea"
            value={picks.line}
            onChange={(e) => set({ line: e.target.value })}
            placeholder={W.linePlaceholder}
            aria-invalid={!!lineBad}
            aria-describedby="estudio-linea-nota"
            className={`mt-2 h-12 w-full rounded-xl bg-white px-3 font-sans text-[15px] sm:px-4 sm:text-base text-ink outline-none inset-ring-[1.5px] placeholder:text-ink-tertiary focus:inset-ring-2 focus:inset-ring-secondary ${lineBad ? 'inset-ring-error' : 'inset-ring-separator'}`}
          />
          <div id="estudio-linea-nota" className="mt-1 flex items-start justify-between gap-3">
            <span>{lineBad && <ErrorLine>{W.lineBad}</ErrorLine>}</span>
            <span className={`shrink-0 font-sans text-xs ${picks.line.length > LINE_MAX ? 'text-error-strong' : 'text-ink-secondary'}`}>{picks.line.length} / {LINE_MAX}</span>
          </div>
            </>
          )}
          <p className="mt-4 flex items-start sm:hidden gap-3 rounded-2xl bg-surface-muted px-4 py-3 font-sans text-[15px] leading-5 text-ink">
            <Sparkles aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-secondary" />
            <span>{W.aiNotice} <Link to="/terms" target="_blank" className={`rounded font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>{W.terms}</Link></span>
          </p>


        </section>

        <aside className={CARD} aria-label={W.notifyTitle}>
          <h2 className="font-sans text-base font-medium text-ink">{W.notifyTitle}</h2>
          <ul className="mt-2">
            <li className="flex items-center justify-between gap-3 border-b border-separator/50 py-1"><Checkbox label={W.notifyApp} checked={picks.notifyBy.includes('app')} onChange={(v) => toggleNotify('app', v)} /></li>
            <li className="flex items-center justify-between gap-3 py-1"><Checkbox label={W.notifyEmail} checked={picks.notifyBy.includes('email')} onChange={(v) => toggleNotify('email', v)} />{access.email && <span className="min-w-0 truncate font-sans text-[13px] text-ink-secondary">{access.email}</span>}</li>
          </ul>
          {picks.notifyBy.length === 0 && <ErrorLine className="mt-2">{W.notifyNone}</ErrorLine>}
          <p className="mt-3 border-t border-separator/50 pt-3 font-sans text-sm leading-5 text-ink-secondary">{W.takes}</p>

          {/* STU-UX-NAV: the price's own place while it is quoted (cost card + its lines), so the button under it does not jump. */}
          {money.kind === 'loading' && <div data-testid="cost-space" aria-hidden="true" className="mt-4"><SkeletonBlock className="h-[118px] rounded-2xl" /><SkeletonBlock className="mt-2 h-5 w-3/4 rounded-md" /><SkeletonBlock className="mt-3 h-16 rounded-md opacity-60" /></div>}
          {money.kind === 'error' && <ErrorLine className="mt-4">{money.message}</ErrorLine>}
          {money.kind === 'started' && <p role="status" className="mt-4 flex items-center gap-2.5 rounded-2xl bg-yellow-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink"><Info aria-hidden="true" className="h-5 w-5 shrink-0" />{refusalWords('already_started')}</p>}
          {total !== null && split && (
            <>
              <div className="mt-4 rounded-2xl bg-white p-4 inset-ring-[1.5px] inset-ring-separator" data-testid="cost">
                <p className="flex items-baseline justify-between gap-3"><span className="font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.cost}</span><span className="font-serif text-[26px] font-normal leading-8 text-ink">{W.credits(total)}</span></p>
                {balance !== null && (
                  <dl className="mt-3 flex flex-col gap-2 border-t border-separator/50 pt-3 font-sans text-sm">
                    <div className="flex justify-between"><dt className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.balance}</dt><dd className="font-bold text-ink">{W.credits(balance)}</dd></div>
                    {money.kind === 'short'
                      ? <div className="flex justify-between"><dt className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.missing}</dt><dd className="font-bold text-error-strong">{W.credits(total - balance)}</dd></div>
                      : <div className="flex justify-between"><dt className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.balanceAfter}</dt><dd className="font-bold text-ink">{W.credits(balance - total)}</dd></div>}
                  </dl>
                )}
              </div>
              {split.ai > 0 && <p className="mt-3 font-sans text-sm leading-5 text-ink">{W.split(split.video, split.ai, split.photos)}</p>}
              <p className="mt-2 font-sans text-sm leading-5 text-ink">{W.includesChanges}</p>
              {includedFirst && !needsApproval && <p className="mt-2 font-sans text-sm leading-5 text-ink-secondary">{W.includedFirst}</p>}
              {money.kind === 'short' && <p role="status" className="mt-3 flex items-center gap-2.5 rounded-xl bg-yellow-soft px-3 py-2.5 font-sans text-sm leading-5 text-ink"><Wallet aria-hidden="true" className="h-5 w-5 shrink-0" />{W.notEnough}</p>}
              {needsApproval && <p className="mt-3 flex items-center gap-2.5 rounded-xl bg-green-soft px-3 py-2.5 font-sans text-sm leading-5 text-ink"><Lock aria-hidden="true" className="h-5 w-5 shrink-0" />{W.askStrip}</p>}
              <p className="mt-3 font-sans text-[12px] leading-4 text-ink-secondary">{W.fine}</p>
            </>
          )}

          <div className="mt-4 max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:-mx-4 max-lg:-mb-4 max-lg:rounded-b-[20px] max-lg:bg-white max-lg:px-4 max-lg:pb-3 max-lg:pt-3 max-lg:shadow-[0_-6px_16px_rgba(0,0,0,0.06)]">
            {error && <ErrorLine className="mb-2">{error}</ErrorLine>}
            {money.kind === 'short' ? (
              <>
                {access.canBuy && <Button variant="main" className="h-12 w-full" disabled={!canGo} isLoading={busy} onClick={() => void buy()}><Wallet aria-hidden="true" className="h-[18px] w-[18px]" />{W.buy}</Button>}
                <Button variant="main" className="mt-2 h-12 w-full" disabled>{W.generate}</Button>
              </>
            ) : (
              <>
                <Button variant="main" className="h-12 w-full" disabled={!canGo || money.kind !== 'ready' || asked} isLoading={busy} onClick={() => void generate()}>{needsApproval ? W.ask : W.generate}</Button>
                {needsApproval && <p className="mt-2 text-center font-sans text-[13px] leading-4 text-ink-secondary">{W.askHours}</p>}
              </>
            )}
            {money.kind !== 'short' && <Link to={`/app/estudio?propiedad=${encodeURIComponent(request.listingId)}`} className={`mt-1 flex h-11 items-center justify-center rounded font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:underline ${FOCUS_RING}`}>{W.back}</Link>}
          </div>
        </aside>
      </div>
    </div>
  )
}
