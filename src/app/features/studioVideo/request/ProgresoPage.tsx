// STU-WEB-REQ — «Creando tu video» (Paso 4–5 of the storyboard; concept w-ea-progreso / w-sb2-creando on a computer, m-w-ea-progreso on a
// phone; the cancel window w-sb2-cancelar, the refused state w-z-ea-cancel-refused, and the landing after a cancel w-sb2-cancelado, which
// is «Revisa tu video» with a strip). The credits are reserved (not spent); she may leave and use Oqupa; the page asks the server how
// the job stands every few seconds. CANCELAR PROYECTO is offered only while the server says no paid step has started (all credits come
// back); afterwards the page says «Ya empezamos a crearlo.» and the button is off.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Bell, Check, Hourglass, Info, LoaderCircle, X } from 'lucide-react'
import BackLink from '@/app/components/ui/BackLink'
import Button from '@/app/components/ui/Button'
import EmptyState from '@/app/components/ui/EmptyState'
import ErrorLine from '@/app/components/ui/ErrorLine'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING, InlineSpinner } from '@/app/components/ui/states'
import { cancelJob, readProject, videoStatus, type VideoStatus } from '../studioVideoApi'
import { loadVideoListing } from './videoListings'
import { optionsPath, REQUEST_ID } from './videoReturn'
import { BACK_PROYECTOS, PROGRESO as W, refusalWords } from './videoWords'
import { PAGE as PROJECT_PAGE } from '../projects/projectsWords'
import { asShape, videoWord, type Shape } from '../shape'
import type { VideoAccess } from './videoAccess'

const PAGE = 'mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
export const POLL_MS = 4000

/** Which of the five drawn steps is under way, from the stage the server tells (steps before it read as done). The server maps the
 * worker's real phase onto these (STU-PROGRESS); the final checks are part of «Editando tu video». */
export function stageIndex(stage: VideoStatus['stage'] | undefined): number {
  if (stage === 'editing') return 4
  if (stage === 'music') return 3
  if (stage === 'generating') return 2
  return 1
}

export default function ProgresoPage({ access }: { access: Extract<VideoAccess, { status: 'on' }> }) {
  const { projectId = '', jobId = '' } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const [params] = useSearchParams()
  const pedidoParam = params.get('pedido')
  const pedido = pedidoParam && REQUEST_ID.test(pedidoParam) ? pedidoParam : null
  const ctx = useMemo(() => ({ accountKey: access.accountKey, uid: access.uid }), [access.accountKey, access.uid])
  const [video, setVideo] = useState<VideoStatus | null>(null)
  const [failed, setFailed] = useState<false | 'gone' | 'error'>(false)
  const [title, setTitle] = useState<string | null>(null)
  // STU-SHAPE-WEB: the video's shape, read with the property's name (best effort); plain «Video» and the 9:16 card until it is known.
  const [shape, setShape] = useState<Shape | undefined>(undefined)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const stateCredits = (loc.state as { credits?: number } | null)?.credits ?? null

  const refresh = useCallback(async (): Promise<VideoStatus | 'gone' | null> => {
    const r = await videoStatus(ctx, projectId, jobId)
    if (!r.ok) { const gone = r.code === 'not_found'; setFailed(gone ? 'gone' : 'error'); return gone ? 'gone' : null }
    setFailed(false)
    setVideo(r.video)
    return r.video
  }, [ctx, projectId, jobId])

  // The page updates by itself until the job has an end.
  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      const v = await refresh()
      if (stopped) return
      if (v === 'gone') return // a job that is not there never appears: stop asking
      if (v && v.state !== 'working') return
      timer = setTimeout(() => void tick(), POLL_MS)
    }
    void tick()
    return () => { stopped = true; if (timer) clearTimeout(timer) }
  }, [refresh, attempt])

  // The property's name, for the line under the title (best effort).
  useEffect(() => {
    let stopped = false
    void readProject(ctx, projectId).then(async (p) => {
      const listingId = p.ok ? ((p.project.property as { listingId?: string } | null)?.listingId ?? null) : null
      if (p.ok && !stopped) { const vo = (p.project.video as { options?: { shape?: unknown } } | null | undefined)?.options; setShape(asShape(p.project.shape) ?? asShape(vo?.shape)) }
      const l = listingId ? await loadVideoListing(listingId).catch(() => null) : null
      if (!stopped && l) setTitle(l.title)
    }, () => {})
    return () => { stopped = true }
  }, [ctx, projectId])

  const credits = video?.credits ?? stateCredits
  const index = stageIndex(video?.stage)
  const working = video?.state === 'working'
  const refused = working && video?.canCancel === false

  async function doCancel() {
    setBusy(true)
    setCancelError(null)
    const out = await cancelJob(ctx, jobId, `cancel-${jobId}`)
    setBusy(false)
    if (!out.ok) {
      if (out.code === 'already_started') { setConfirm(false); void refresh(); return }
      setCancelError(refusalWords(out.code))
      return
    }
    nav(pedido ? `${optionsPath(pedido)}?cancelado=1` : '/app/estudio/proyectos', { replace: true })
  }

  // STU-UX-NAV: a failed job shows the drawn failure screen (w-ea-fallo / m-w-ea-fallo: chip, words, INTENTAR NUEVAMENTE), which is
  // the project page's; never the steps with a spinner and one red line.
  if (video?.state === 'failed') return <Navigate to={`/app/estudio/proyectos/${encodeURIComponent(projectId)}`} replace />
  // STU-UX-NAV: a job that is not hers or not there says so, with the way to Mis proyectos (a retry could never work).
  if (failed === 'gone' && !video) {
    return <div className={PAGE}><BackLink to="/app/estudio/proyectos">{BACK_PROYECTOS}</BackLink><EmptyState icon="house" tone="muted" title={PROJECT_PAGE.notFound} action={{ label: BACK_PROYECTOS, variant: 'outline', onClick: () => nav('/app/estudio/proyectos') }} className="py-16" /></div>
  }
  if (failed && !video) {
    return <div className={PAGE}><BackLink to="/app/estudio/proyectos">{BACK_PROYECTOS}</BackLink><EmptyState icon="offline" tone="muted" title={W.loadFailed} action={{ label: W.retry, variant: 'outline', onClick: () => setAttempt((n) => n + 1) }} className="py-16" /></div>
  }

  return (
    <div className={PAGE}>
      <BackLink to="/app/estudio/proyectos">{BACK_PROYECTOS}</BackLink>
      <h1 className="mt-3 font-serif text-[28px] font-normal leading-9 text-ink">{W.title}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-sm text-ink-secondary">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-yellow-soft px-2.5 py-1 text-[11px] font-medium uppercase tracking-[1px] text-ink">
          {working || !video ? <LoaderCircle aria-hidden="true" className="h-3 w-3 animate-spin" /> : null}{W.inProgress}
        </span>
        <span>{title ?? 'Tu propiedad'} · {videoWord(shape)} · Oqupa IA</span>
      </p>

      {video?.state === 'ready' && (
        <p role="status" className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-green-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink"><Check aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" />{W.ready}
          <Link to={`/app/estudio/proyectos/${projectId}`} className={`ml-auto rounded font-bold uppercase tracking-[1px] text-secondary hover:underline ${FOCUS_RING}`}>{W.seeVideo}</Link></p>
      )}
      {video?.state === 'cancelled' && <p role="status" className="mt-4 rounded-2xl bg-green-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink">{W.cancelledNow}</p>}
      {refused && <p role="status" className="mt-4 flex items-center gap-2.5 rounded-2xl bg-yellow-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink"><Info aria-hidden="true" className="h-5 w-5 shrink-0" /><span><strong className="font-bold">{W.started}</strong>{W.started2}</span></p>}
      {/* STU-UX-NAV: the reserved-credits line keeps its place until the status arrives, so the steps never jump (shift 0.22 measured). */}
      {!video && <p data-testid="reserved-space" aria-hidden="true" className="invisible mt-4 flex items-center gap-3 rounded-2xl px-4 py-3 font-sans text-[15px] leading-5"><Hourglass className="h-5 w-5 shrink-0" /><span className="flex-1">{W.reserved(credits ?? 20)}</span><span className="shrink-0">{W.movements}</span></p>}
      {working && !refused && credits !== null && credits > 0 && (
        <p className="mt-4 flex items-center gap-3 rounded-2xl bg-green-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink" data-testid="reserved">
          <Hourglass aria-hidden="true" className="h-5 w-5 shrink-0" /><span className="flex-1">{credits === 1 ? W.reservedOne : W.reserved(credits)}</span>
          <Link to="/app/estudio/movimientos" className={`shrink-0 rounded font-medium text-secondary hover:underline ${FOCUS_RING}`}>{W.movements}</Link>
        </p>
      )}

      <div className={`mt-5 grid gap-4 md:items-start ${shape === 'landscape' ? 'md:grid-cols-[380px_minmax(0,1fr)]' : 'md:grid-cols-[214px_minmax(0,1fr)]'}`}>
        {/* On a phone the steps come right under the title (m-w-ea-progreso draws no video box there). */}
        <div data-testid="video-box" className={`relative mx-auto hidden w-full items-center justify-center overflow-hidden rounded-3xl bg-green-soft md:flex ${shape === 'landscape' ? 'aspect-video' : 'aspect-[9/16]'}`} aria-hidden="true">
          <div className="flex flex-col items-center gap-2 px-3 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-white/80"><InlineSpinner size={22} className="text-secondary" /></span>
            <span className="rounded-full bg-white/85 px-3 py-1 font-sans text-sm font-medium text-ink">{W.placeholder}</span>
            <span className="rounded-full bg-white/70 px-2.5 py-0.5 font-sans text-xs text-ink-secondary">{W.placeholderSub}</span>
          </div>
        </div>
        <ol className="rounded-[20px] bg-white p-5 shadow-light" aria-label={W.title}>
          {W.stages.map((s, i) => {
            const done = video?.state === 'ready' || i < index
            const now = !done && i === index && video?.state !== 'cancelled' && video?.state !== 'failed'
            return (
              <li key={s} aria-current={now ? 'step' : undefined} className="flex items-center gap-3 py-2">
                <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full ${done ? 'bg-secondary text-white' : now ? 'inset-ring-2 inset-ring-secondary' : 'bg-surface-muted'}`}>
                  {done ? <Check className="h-4 w-4" strokeWidth={3} /> : now ? <LoaderCircle className="h-4 w-4 animate-spin text-secondary" /> : null}
                </span>
                <span className={`font-sans text-base ${now ? 'font-medium text-ink' : done ? 'text-ink' : 'text-ink-tertiary'}`}>{s}</span>
              </li>
            )
          })}
        </ol>
      </div>

      {working && (
        <>
          <p className="mt-4 flex items-center gap-2.5 rounded-2xl bg-white/60 px-4 py-3 font-sans text-sm leading-5 text-ink-secondary"><Bell aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />{W.leave}</p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Link to="/app/estudio/proyectos" className={`inline-flex h-12 items-center rounded-full bg-white px-6 font-sans font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft ${FOCUS_RING}`}>{W.stay}</Link>
            <button type="button" disabled={refused || !video?.canCancel} onClick={() => setConfirm(true)} className={`min-h-11 cursor-pointer rounded px-2 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:underline disabled:cursor-not-allowed disabled:text-ink-tertiary disabled:no-underline ${FOCUS_RING}`}>{W.cancel}</button>
          </div>
        </>
      )}

      <Modal isOpen={confirm} onClose={() => { if (!busy) setConfirm(false) }} ariaLabel={W.cancelTitle} placement="sheet" hideClose>
        <div data-testid="cancel-dialog">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{W.cancelTitle}</h2>
              <p className="mt-0.5 font-sans text-sm text-ink-secondary">{title ?? 'Tu propiedad'} · {videoWord(shape)}</p>
            </div>
            <button type="button" aria-label={W.cancelBack} disabled={busy} onClick={() => setConfirm(false)} className={`inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}><X aria-hidden="true" className="h-5 w-5" /></button>
          </div>
          <p className="mt-4 font-sans text-[15px] leading-6 text-ink">{W.cancelBody(credits).map((p, i) => (i === 1 && credits ? <strong key={i} className="font-bold">{p}</strong> : <span key={i}>{p}</span>))}</p>
          {cancelError && <ErrorLine className="mt-3">{cancelError}</ErrorLine>}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button variant="outline" className="h-12 sm:flex-1" disabled={busy} onClick={() => setConfirm(false)}>{W.cancelBack}</Button>
            <Button variant="ghost" className="h-12 sm:flex-1" isLoading={busy} onClick={() => void doCancel()}>{W.cancelConfirm}</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
