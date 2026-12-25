// STU-WEB-REQ — «Revisamos tus fotos» (Paso 2 of the storyboard; concept w-z-ea-fotos-ok, -flojas, -pocas and their phone
// versions m-w-z-ea-fotos-*). Opus looked at every photo before anything is charged. Four results on one page:
//   checking   (not drawn: a quiet line while the check runs, logged in missing-designs.md)
//   ok         «Tus N fotos sirven para el video.» → CONTINUAR
//   weak       which photos and why, and «¿Qué hacemos?»: Subir mejores fotos / Mejorarlas con IA / Continuar así
//   too few    fewer than 3 usable: no video, nothing charged, SUBIR FOTOS
// Nothing is reserved or charged on this page. The choice is recorded on the server; the AI price is added to the video's price at
// «Revisa tu video» and shown once.
import { useState, type ReactElement } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Check, CircleCheck, ImagePlus, Images, Sparkles, Sun } from 'lucide-react'
import BackLink from '@/app/components/ui/BackLink'
import Button from '@/app/components/ui/Button'
import EmptyState from '@/app/components/ui/EmptyState'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { FOCUS_RING } from '@/app/components/ui/states'
import { thumbnail } from '@/lib/imageUrl'
import { chooseForRequest, type Choice, type VideoRequest } from '../studioVideoApi'
import { improveNote, splitPhotos, usableCount, type PhotoCell } from './videoLib'
import { BACK_CREAR, FOTOS, refusalWords } from './videoWords'
import { useVideoRequest } from './useVideoRequest'
import { requestResumePath } from '../nav'
import { FotosSkeleton } from '../skeletons'
import type { VideoAccess } from './videoAccess'

const PAGE = 'mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'rounded-[20px] bg-white p-4 shadow-light sm:p-5'
const LABEL = 'font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary'

function Thumb({ cell, warn }: { cell: PhotoCell; warn: boolean }) {
  return (
    <li className="flex w-[92px] shrink-0 flex-col gap-1.5">
      <span className="relative block h-[70px] w-[92px] overflow-hidden rounded-xl bg-surface-muted">
        {cell.key && <img src={thumbnail(cell.key)} alt="" loading="lazy" className="size-full object-cover" />}
        <span aria-hidden="true" className={`absolute right-1 top-1 flex size-5 items-center justify-center rounded-full ${warn ? 'bg-accent text-ink' : 'bg-secondary text-white'}`}>
          {warn ? <AlertTriangle className="h-3 w-3" strokeWidth={2.6} /> : <Check className="h-3 w-3" strokeWidth={3} />}
        </span>
      </span>
      {warn && cell.reason && <span className="font-sans text-[13px] font-medium leading-4 text-ink">{cell.reason}</span>}
    </li>
  )
}

const Grid = ({ cells, warn, label }: { cells: PhotoCell[]; warn: boolean; label: string }) => (
  <ul aria-label={label} className="flex flex-wrap gap-2.5">{cells.map((c) => <Thumb key={c.index} cell={c} warn={warn} />)}</ul>
)

function Header({ subtitle }: { subtitle: string | null }) {
  return (
    <>
      <BackLink to="/app/estudio">{BACK_CREAR}</BackLink>
      <h1 className="mt-3 font-serif text-[28px] font-normal leading-9 text-ink">{FOTOS.title}</h1>
      {subtitle && <p className="mt-1 font-sans text-sm leading-5 text-ink-secondary">{subtitle}</p>}
    </>
  )
}

export default function FotosPage({ access }: { access: Extract<VideoAccess, { status: 'on' }> }) {
  const { requestId = '' } = useParams()
  const ctx = { accountKey: access.accountKey, uid: access.uid }
  const { view, reload } = useVideoRequest(ctx, requestId)

  // STU-UX-NAV: the page's own shape while the request is read (the same skeleton as the shell's and the route's waiting).
  if (view.kind === 'loading') return <FotosSkeleton checking={view.analyzing ? FOTOS.checking : null} />
  if (view.kind === 'error' || view.kind === 'timeout') {
    const text = view.kind === 'timeout' ? FOTOS.failed : view.code === 'not_found' ? FOTOS.gone : FOTOS.loadFailed
    return (
      <div className={PAGE}>
        <Header subtitle={null} />
        <EmptyState icon="offline" tone="muted" title={text} action={{ label: FOTOS.tryAgain, variant: 'outline', onClick: reload }} className="py-16" />
      </div>
    )
  }
  const { request, listing } = view
  // STU-UX-NAV: a request that went further opens where it stands: its video (being made or delivered), or «Revisa tu video».
  const resume = requestResumePath(request)
  if (resume !== `/app/estudio/video/${encodeURIComponent(request.requestId)}`) return <Navigate to={resume} replace />
  const name = listing?.title ?? 'Tu propiedad'
  const subtitle = FOTOS.subtitle(name, request.photoCount)

  if (request.state === 'failed') {
    return <div className={PAGE}><Header subtitle={subtitle} /><div className={`${CARD} mt-5`}><ErrorLine>{FOTOS.failed}</ErrorLine><Link to={`/app/estudio?propiedad=${encodeURIComponent(request.listingId)}`} className={`mt-3 inline-block rounded font-sans text-[15px] font-medium text-secondary underline ${FOCUS_RING}`}>{FOTOS.tryAgain}</Link></div></div>
  }
  if (request.state === 'closed') {
    return <div className={PAGE}><Header subtitle={subtitle} /><div className={`${CARD} mt-5 font-sans text-[15px] text-ink-secondary`}>{FOTOS.closed}</div></div>
  }
  const outcome = request.analysis?.outcome ?? (request.state === 'refused' ? 'too_few' : null)
  if (outcome === 'too_few') return <TooFew request={request} subtitle={subtitle} listingId={request.listingId} />
  if (outcome === 'weak') return <Weak ctx={ctx} request={request} subtitle={subtitle} />
  return <AllGood request={request} subtitle={subtitle} />
}

function AllGood({ request, subtitle }: { request: VideoRequest; subtitle: string }) {
  const nav = useNavigate()
  const { good } = splitPhotos(request)
  return (
    <div className={PAGE}>
      <Header subtitle={subtitle} />
      <section className={`${CARD} mt-5 lg:max-w-[780px]`}>
        <p className="flex items-center gap-2.5 rounded-xl bg-green-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink"><CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" />{FOTOS.allGood(good.length || request.photoCount)}</p>
        <div className="mt-4"><Grid cells={good} warn={false} label={FOTOS.theseWork} /></div>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="main" className="w-full sm:w-auto sm:min-w-[184px]" onClick={() => nav(`/app/estudio/video/${request.requestId}/opciones`, { replace: true })}>{FOTOS.continue}</Button>
          <p className="font-sans text-sm text-ink-secondary">{FOTOS.originals}</p>
        </div>
      </section>
    </div>
  )
}

function TooFew({ request, subtitle, listingId }: { request: VideoRequest; subtitle: string; listingId: string }) {
  const { weak, good } = splitPhotos(request)
  const n = usableCount(request) || good.length
  return (
    <div className={PAGE}>
      <Header subtitle={subtitle} />
      <section className={`${CARD} mt-5 lg:max-w-[780px]`}>
        <p className="flex items-start gap-2.5 rounded-xl bg-yellow-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink" role="status">
          <Images aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-ink" />
          <span><strong className="font-bold">{FOTOS.fewTitle}</strong>{FOTOS.fewBody(n)}</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Grid cells={good} warn={false} label={FOTOS.theseWork} />
          <Grid cells={weak} warn label={FOTOS.these} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link to={`/app/listings/${listingId}/edit`} className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-secondary px-6 font-sans font-bold uppercase tracking-[1px] text-white hover:bg-green-d sm:w-auto ${FOCUS_RING}`}><ImagePlus aria-hidden="true" className="h-[18px] w-[18px]" />{FOTOS.uploadPhotos}</Link>
          <p className="font-sans text-sm text-ink-secondary">{FOTOS.nothingCharged}</p>
        </div>
      </section>
    </div>
  )
}

type Pick = 'upload' | 'improve' | 'keep'

function Weak({ ctx, request, subtitle }: { ctx: { accountKey: string; uid: string }; request: VideoRequest; subtitle: string }) {
  const nav = useNavigate()
  const { weak, good } = splitPhotos(request)
  const canImprove = !!request.aiPhotos
  const [pick, setPick] = useState<Pick>(canImprove ? 'improve' : 'keep')
  const [withAi, setWithAi] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const note = improveNote(request)

  async function go() {
    setBusy(true)
    setError(null)
    const choice: Choice = pick === 'upload' ? 'upload' : pick === 'improve' && withAi ? 'improve_ai' : 'continue'
    const out = await chooseForRequest(ctx, request.requestId, choice, `choose-${request.requestId}-${choice}`)
    if (!out.ok) { setBusy(false); setError(refusalWords(out.code)); return }
    nav(choice === 'upload' ? `/app/listings/${request.listingId}/edit` : `/app/estudio/video/${request.requestId}/opciones`, { replace: choice !== 'upload' })
  }

  const option = (value: Pick, icon: ReactElement, title: string, sub: string, extra?: ReactElement) => {
    const on = pick === value
    return (
      <div className={`rounded-2xl p-3 ${on ? 'border-2 border-secondary bg-green-soft/60' : 'border-2 border-separator/60 bg-white'}`}>
        <label className="flex cursor-pointer items-center gap-3 has-[:focus-visible]:rounded-lg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-secondary">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-green-soft text-secondary">{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-sans text-base font-medium leading-5 text-ink">{title}</span>
            <span className="block font-sans text-sm leading-5 text-ink-secondary">{sub}</span>
          </span>
          <input type="radio" name="que-hacemos" value={value} checked={on} onChange={() => setPick(value)} className="peer sr-only" />
          <span aria-hidden="true" className={`flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${on ? 'border-secondary' : 'border-ink-tertiary'}`}>{on && <span className="size-2.5 rounded-full bg-secondary" />}</span>
        </label>
        {on && extra}
      </div>
    )
  }

  return (
    <div className={PAGE}>
      <Header subtitle={subtitle} />
      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section className={CARD}>
          <p className="flex items-center gap-2.5 rounded-xl bg-yellow-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink" role="status"><Sun aria-hidden="true" className="h-5 w-5 shrink-0" />{FOTOS.weak(weak.length)}</p>
          <p className={`${LABEL} mt-5`}>{FOTOS.these}</p>
          <div className="mt-2"><Grid cells={weak} warn label={FOTOS.these} /></div>
          {weak.some((c) => c.reason === 'No muestra la propiedad') && <p className="mt-3 font-sans text-sm leading-5 text-ink-secondary">{FOTOS.omitNote}</p>}
          {good.length > 0 && <>
            <p className={`${LABEL} mt-5`}>{FOTOS.theseWork}</p>
            <div className="mt-2"><Grid cells={good} warn={false} label={FOTOS.theseWork} /></div>
          </>}
        </section>

        <section className={CARD}>
          <h2 className="font-sans text-base font-medium text-ink">{FOTOS.whatDo}</h2>
          <div className="mt-3 flex flex-col gap-2.5" role="radiogroup" aria-label={FOTOS.whatDo}>
            {option('upload', <ImagePlus className="h-5 w-5" />, FOTOS.upload, FOTOS.uploadNote)}
            {canImprove && option('improve', <Sparkles className="h-5 w-5" />, FOTOS.improve, note,
              <ul className="mt-3 flex flex-col divide-y divide-separator/60 border-t border-separator/60 pl-2">
                <li className="flex min-h-11 items-center gap-3 py-2">
                  <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-[7px] bg-secondary text-white"><Check className="h-4 w-4" strokeWidth={3} /></span>
                  <span className="flex-1 font-sans text-[15px] text-ink">{FOTOS.fixFree}</span>
                  <span className="font-sans text-sm font-bold text-secondary">{FOTOS.free}</span>
                </li>
                <li className="flex min-h-11 items-center gap-3 py-2">
                  <button type="button" role="checkbox" aria-checked={withAi} aria-label={FOTOS.fixAi} onClick={() => setWithAi((v) => !v)} className={`flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-[7px] ${withAi ? 'bg-secondary text-white' : 'bg-white inset-ring-2 inset-ring-separator'} ${FOCUS_RING}`}>{withAi && <Check className="h-4 w-4" strokeWidth={3} />}</button>
                  <span className="flex-1"><span className="block font-sans text-[15px] text-ink">{FOTOS.fixAi}</span><span className="block font-sans text-[13px] leading-4 text-ink-secondary">{FOTOS.fixAiNote}</span></span>
                  <span className="font-sans text-sm font-bold text-ink">{FOTOS.credits(request.aiPhotos!.credits)}</span>
                </li>
              </ul>)}
            {option('keep', <ArrowRight className="h-5 w-5" />, FOTOS.keep, FOTOS.keepNote)}
          </div>
          <Button variant="main" className="mt-4 h-12 w-full" isLoading={busy} onClick={() => void go()}>{FOTOS.continue}</Button>
          {error && <ErrorLine className="mt-3">{error}</ErrorLine>}
          {canImprove && <p className="mt-3 text-center font-sans text-[13px] leading-4 text-ink-secondary">{FOTOS.priceNote}</p>}
        </section>
      </div>
    </div>
  )
}
