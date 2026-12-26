// STU-WEB-PROJ — the project page of Estudio IA: the finished video (concept w-z-ea-v-listo / m-w-z-ea-v-listo: play, download,
// share, «Lo que elegiste», Versiones, Rehacer), the «No pudimos completar tu proyecto» page (w-ea-fallo / m-w-ea-fallo) and a
// short waiting page while the first video is made. Opened from a «Tu video está listo» notification or email, and from Mis proyectos.
import { useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertTriangle, Check, Download, LoaderCircle, Minus, Quote, RefreshCw, Share2 } from 'lucide-react'
import BackLink from '@/app/components/ui/BackLink'
import EmptyState from '@/app/components/ui/EmptyState'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { FOCUS_RING } from '@/app/components/ui/states'
import { downloadFile } from '@/app/features/share/shareKit'
import { freshDownloadUrl, restoreVersion, retryVideo, type Ctx, type Options, type ProjectDetail } from '../projectsApi'
import { agoWords, currentVideo, mmss, pageState, readyVersions, redoPanel } from '../projectsLib'
import { CANCELLED, CHOSEN, CREATE_PATH, FAILURE, LIST, MOVEMENTS_PATH, PAGE, PROJECTS_PATH, VERSIONS, WORKING } from '../projectsWords'
import type { Shape } from '../../shape'
import { useProject } from '../useProject'
import { useListingInfo } from '../useListingCover'
import { projectRedirect } from '../../nav'
import { VideoSkeleton } from '../../skeletons'
import RehacerPanel from './RehacerPanel'
import ShareSheet from './ShareSheet'

const WRAP = 'mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'rounded-[20px] bg-white shadow-light'
const OUTLINE = `inline-flex h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft ${FOCUS_RING}`
const SOLID = `inline-flex h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-green-d disabled:opacity-60 ${FOCUS_RING}`

function Chip({ tone, children }: { tone: 'ready' | 'failed' | 'working'; children: ReactNode }) {
  const c = tone === 'failed' ? 'bg-red-soft text-error-strong' : 'bg-green-soft text-green-d'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-sans text-xs font-medium uppercase tracking-[1px] ${c}`}>
      {tone !== 'failed' && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-secondary" />}
      {children}
    </span>
  )
}

function Title({ children }: { children: ReactNode }) {
  return <h1 className="mt-3 font-serif text-[28px] font-normal leading-9 text-ink sm:text-[40px] sm:leading-[48px]">{children}</h1>
}

function Chosen({ options, shape, line, bestOf, company, companyName }: { options: Options; shape: Shape | undefined; line: string; bestOf: string; company: boolean; companyName: string | null }) {
  // STU-SHAPE-WEB (ADR-121): the format and who presents lead the list (they replace the stale «Voz en off»; a presenter always speaks).
  const rows: Array<[string, boolean]> = [
    ...(shape ? [[CHOSEN.shape[shape], true] as [string, boolean]] : []),
    ...(options.presenter ? [[CHOSEN.presenter[options.presenter === 'man' ? 'man' : 'woman'], true] as [string, boolean]] : []),
    [CHOSEN.profilePhoto, options.profilePhoto],
    ...(company || options.agencyLogo ? [[CHOSEN.agencyLogo(companyName), options.agencyLogo] as [string, boolean]] : []),
    [CHOSEN.aiLabelWholeVideo, options.aiLabelWholeVideo],
    ...(options.presenter ? [] : [[CHOSEN.voiceOver, options.voiceOver] as [string, boolean]]), // an older video with no presenter keeps its voice row
    ...(options.showPhone ? [[CHOSEN.showPhone, true] as [string, boolean]] : []),
  ]
  return (
    <section aria-label={CHOSEN.title} className={`${CARD} p-5`}>
      <h2 className="font-sans text-[13px] font-medium uppercase tracking-[1px] text-ink-secondary">{CHOSEN.title}</h2>
      <ul className="mt-3 space-y-3">
        {rows.map(([label, on]) => (
          <li key={label} className={`flex items-center gap-3 font-sans text-lg leading-6 ${on ? 'text-ink' : 'text-ink-secondary'}`}>
            {on ? <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" /> : <Minus aria-hidden="true" className="h-5 w-5 shrink-0" />}
            <span>{label}</span><span className="sr-only">{on ? `: ${CHOSEN.on}` : `: ${CHOSEN.off}`}</span>
          </li>
        ))}
        {/* STU-QUESTION: «Lo mejor: …» on one line (ellipsis); older videos keep their own line as it was. */}
        {bestOf.trim()
          ? <li className="flex items-center gap-3 font-sans text-lg leading-6 text-ink"><Quote aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" /><span className="min-w-0 truncate" title={bestOf}>{CHOSEN.bestOf(bestOf.trim())}</span></li>
          : line && <li className="flex items-center gap-3 font-sans text-lg leading-6 text-ink"><Quote aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" /><span>{CHOSEN.line(line)}</span></li>}
      </ul>
    </section>
  )
}

function Versions({ project, ctx, onChanged, now }: { project: ProjectDetail; ctx: Ctx; onChanged: () => Promise<void>; now: number }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const list = readyVersions(project)
  const currentId = currentVideo(project)?.version.versionId
  async function restore(id: string) {
    setBusy(id); setErr(null)
    const out = await restoreVersion(ctx, project.projectId, id)
    if (!out.ok) setErr(VERSIONS.restoreFailed)
    await onChanged()
    setBusy(null)
  }
  return (
    <section aria-label={VERSIONS.title}>
      <h2 className="font-sans text-[13px] font-medium uppercase tracking-[1px] text-ink-secondary">{VERSIONS.title}</h2>
      <ul className={`mt-2 divide-y divide-border ${CARD} px-4`}>
        {list.map((v) => {
          const current = v.versionId === currentId
          const when = agoWords(v.finishedAtMs ?? v.createdAtMs, now)
          return (
            <li key={v.versionId} className="flex items-center gap-3 py-3">
              <span aria-hidden="true" className={`hidden h-6 w-6 shrink-0 items-center justify-center lg:flex rounded-full border-2 ${current ? 'border-secondary bg-secondary' : 'border-separator'}`}>{current && <span className="h-2 w-2 rounded-full bg-white" />}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-sans text-lg font-medium leading-6 text-ink">{VERSIONS.version(v.number)}</span>
                <span className="block font-sans text-base leading-5 text-ink-secondary">{v.number === 1 ? VERSIONS.first : ''}<span className="hidden lg:inline">{v.number === 1 && when ? ' · ' : ''}{when}</span></span>
              </span>
              {current
                ? <span className="rounded-full bg-green-soft px-3 py-1 font-sans text-[11px] font-medium uppercase tracking-[1px] text-green-d">{VERSIONS.current}</span>
                : <button type="button" disabled={busy !== null} aria-label={VERSIONS.restoreLabel(v.number)} onClick={() => { void restore(v.versionId) }} className={`-mr-3 min-h-[44px] cursor-pointer rounded px-3 font-sans text-base font-medium text-secondary hover:underline disabled:opacity-60 ${FOCUS_RING}`}>{busy === v.versionId ? VERSIONS.restoring : VERSIONS.restore}</button>}
            </li>
          )
        })}
      </ul>
      {err && <ErrorLine className="mt-2">{err}</ErrorLine>}
    </section>
  )
}

function Delivered({ project, ctx, company, companyName, reload }: { project: ProjectDetail; ctx: Ctx; company: boolean; companyName: string | null; reload: () => Promise<void> }) {
  const cur = currentVideo(project)!
  const panel = redoPanel(project)
  const [seconds, setSeconds] = useState<number | null>(null)
  const [share, setShare] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const retried = useRef(false)
  const now = Date.now()
  const propertyLink = project.listingId ? `${window.location.origin}/property/${encodeURIComponent(project.listingId)}` : null

  // The link on the page lasts 15 minutes: a fresh one is asked for at the click, never reused from a stale tab.
  const download = async (): Promise<'downloaded' | 'opened' | 'failed'> => {
    const url = (await freshDownloadUrl(ctx, project.projectId, cur.version.versionId)) ?? cur.url
    const slug = project.title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'video'
    return downloadFile(url, `oqupa-${slug}-v${cur.version.number}.mp4`)
  }
  async function onDownload() {
    setBusy(true); setError(null)
    if ((await download()) === 'failed') setError(PAGE.downloadFailed)
    setBusy(false)
  }
  const shape = project.shape ?? project.video?.options.shape
  const land = shape === 'landscape'
  const meta = [shape ? PAGE.videoShape[shape] : PAGE.video, seconds !== null ? PAGE.seconds(Math.round(seconds)) : null, PAGE.version(cur.version.number), LIST.via[project.via] ?? null].filter(Boolean).join(' · ')

  return (
    <div className={WRAP}>
      <div className="grid grid-cols-[2fr_3fr] items-start gap-x-4 gap-y-5 lg:grid-cols-[300px_minmax(0,1fr)_380px] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8">
        <header className="col-span-2 col-start-1 row-start-1 lg:col-span-2">
          <BackLink to={PROJECTS_PATH}>{PAGE.back}</BackLink>
          <Title>{project.title}</Title>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-base text-ink-secondary"><Chip tone="ready">{PAGE.ready}</Chip><span>{meta}</span></p>
        </header>

        <div className={land ? 'col-span-2 col-start-1 row-start-2 lg:col-span-2' : 'col-start-1 row-span-2 row-start-2 lg:row-span-2'}>
          <video key={cur.url} src={cur.url} poster={cur.posterUrl ?? undefined} controls playsInline preload="metadata" aria-label={PAGE.videoLabel(project.title)}
            onLoadedMetadata={(e) => setSeconds(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : null)}
            onError={() => { if (!retried.current) { retried.current = true; void reload() } else setError(PAGE.videoExpired) }}
            className={`w-full rounded-3xl bg-ink object-cover shadow-md ${land ? 'aspect-video' : 'aspect-[9/16]'}`} />
          {seconds !== null && <p className="sr-only">{mmss(seconds)}</p>}
        </div>

        <div className={land ? 'col-span-2 col-start-1 row-start-3 flex flex-row flex-wrap gap-3 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:mt-9 lg:justify-end lg:self-start' : 'col-start-2 row-start-2 flex flex-col gap-3 lg:col-start-3 lg:row-start-1 lg:mt-9 lg:flex-row lg:justify-end lg:self-start'}>
          <button type="button" disabled={busy} onClick={() => { void onDownload() }} className={SOLID}><Download aria-hidden="true" className="h-[18px] w-[18px]" />{busy ? PAGE.downloading : PAGE.download}</button>
          <button type="button" onClick={() => setShare(true)} className={OUTLINE}><Share2 aria-hidden="true" className="hidden h-[18px] w-[18px] lg:block" />{PAGE.share}</button>
        </div>

        <div className={land ? 'col-span-2 col-start-1 row-start-4 lg:col-span-1 lg:col-start-3 lg:row-start-2' : 'col-start-2 row-start-3 lg:col-start-3 lg:row-start-2'}><Versions project={project} ctx={ctx} onChanged={reload} now={now} /></div>

        {panel && <div className={land ? 'col-span-2 col-start-1 row-start-5 lg:col-span-1 lg:col-start-3 lg:row-start-3' : 'col-span-2 col-start-1 row-start-4 lg:col-span-1 lg:col-start-3 lg:row-start-3'}><RehacerPanel ctx={ctx} project={project} panel={panel} onChanged={reload} /></div>}

        {project.video && (
          <div className={land ? 'col-span-2 col-start-1 row-start-6 lg:col-span-2 lg:row-start-3 lg:max-w-md' : 'col-span-2 col-start-1 row-start-5 flex flex-col gap-4 lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-2'}>
            <Chosen options={project.video.options} shape={shape} bestOf={project.video.bestOf ?? ''} line={project.video.versionLines[cur.version.versionId] ?? project.video.userLine} company={company} companyName={companyName} />
          </div>
        )}
      </div>
      {error && <ErrorLine className="mt-4">{error}</ErrorLine>}
      <ShareSheet open={share} onClose={() => setShare(false)} title={project.title} versionNumber={cur.version.number} seconds={seconds} posterUrl={cur.posterUrl} propertyLink={propertyLink} download={download} />
    </div>
  )
}

function Failed({ project, ctx, now }: { project: ProjectDetail; ctx: Ctx; now: number }) {
  const navigate = useNavigate()
  const ago = agoWords(project.updatedAtMs, now)
  const [busy, setBusy] = useState(false)
  const asking = useRef(false)
  // STU-RETRY: «Intentar nuevamente abre la confirmación, con su costo»: the server reopens this video's request and «Revisa tu video»
  // opens for it, with what she chose last time. The request id is known only to the person who asked; without it, or when the server
  // refuses (photos changed, request gone), the Estudio home opens with the property chosen, as before.
  const home = project.listingId ? `${CREATE_PATH}?propiedad=${encodeURIComponent(project.listingId)}` : CREATE_PATH
  const requestId = project.request?.requestId ?? (project.video?.mine ? project.video.requestId : null)
  async function retry() {
    if (asking.current) return
    if (!requestId) { navigate(home); return }
    asking.current = true; setBusy(true)
    const out = await retryVideo(ctx, requestId)
    navigate(out.ok ? `${CREATE_PATH}/video/${encodeURIComponent(out.requestId)}/opciones` : home)
  }
  // Phone (m-w-ea-fallo): the message in its card, the note under it in plain grey, the two buttons below. Computer (w-ea-fallo): one card
  // holding the message, the buttons and the italic note.
  return (
    <div className={WRAP}>
      <BackLink to={PROJECTS_PATH}>{PAGE.back}</BackLink>
      <Title>{project.title}</Title>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-base text-ink-secondary"><Chip tone="failed">{FAILURE.chip}</Chip><span>{[PAGE.video, ago, LIST.via[project.via]].filter(Boolean).join(' · ')}</span></p>
      <section className="mt-6 flex flex-col text-center lg:rounded-[20px] lg:bg-white lg:px-6 lg:py-16 lg:shadow-light">
        <div className={`${CARD} px-5 py-5 sm:px-6 sm:py-10 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none`}>
          <span aria-hidden="true" className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-soft text-green-d sm:h-24 sm:w-24"><AlertTriangle className="h-8 w-8 sm:h-10 sm:w-10" strokeWidth={1.6} /></span>
          <h2 className="mx-auto mt-4 max-w-md font-serif text-[26px] font-normal leading-8 text-ink sm:text-[28px] sm:leading-9">{FAILURE.title}</h2>
          <p className="mx-auto mt-2 max-w-md font-sans text-base leading-6 text-ink-secondary sm:mt-3 sm:text-lg sm:leading-7">{FAILURE.line}</p>
        </div>
        {/* Phone (m-w-ea-fallo): card, the note, then the two buttons; computer: buttons, then the italic note. */}
        <div data-testid="failure-actions" className="order-3 mt-4 flex flex-col items-stretch justify-center gap-3 lg:order-2 lg:mt-8 lg:flex-row">
          <button type="button" disabled={busy} aria-busy={busy} onClick={() => { void retry() }} className={SOLID}><RefreshCw aria-hidden="true" className={`h-[18px] w-[18px] ${busy ? 'animate-spin motion-reduce:animate-none' : ''}`} />{FAILURE.retry}</button>
          <Link to={PROJECTS_PATH} className={OUTLINE}>{FAILURE.back}</Link>
        </div>
        <p className="order-2 mx-auto mt-4 max-w-lg font-sans text-[15px] leading-5 text-ink-secondary lg:order-3 lg:mt-5 lg:text-base lg:leading-6 lg:font-serif lg:font-light lg:italic">{FAILURE.note}</p>
      </section>
      <p className="mt-5 hidden text-center lg:block"><Link to={MOVEMENTS_PATH} className={`rounded font-sans text-base font-medium text-secondary hover:underline ${FOCUS_RING}`}>{FAILURE.movements}</Link></p>
    </div>
  )
}

function Waiting({ project }: { project: ProjectDetail }) {
  return (
    <div className={WRAP}>
      <BackLink to={PROJECTS_PATH}>{PAGE.back}</BackLink>
      <Title>{project.title}</Title>
      <p className="mt-2"><Chip tone="working">{WORKING.chip}</Chip></p>
      <section className={`${CARD} mt-6 px-6 py-12 text-center`} role="status">
        <LoaderCircle aria-hidden="true" className="mx-auto h-10 w-10 animate-spin text-secondary motion-reduce:animate-none" />
        <h2 className="mt-5 font-serif text-[28px] font-normal leading-9 text-ink">{WORKING.title}</h2>
        <p className="mx-auto mt-3 max-w-md font-sans text-lg leading-7 text-ink-secondary">{WORKING.line}</p>
      </section>
    </div>
  )
}

export default function VideoPage({ uid, accountKey, companyName, projectId }: { uid: string; accountKey: string; companyName: string | null; projectId: string }) {
  const ctx: Ctx = { uid, accountKey }
  const { state, reload } = useProject(ctx, projectId)
  const navigate = useNavigate()
  // STU-UX-NAV: the title names the property («Casa en Castilla»), not «Video de la propiedad».
  const { title, settled } = useListingInfo(state.status === 'ok' ? state.project.listingId : null)
  // STU-RETRY: the page's shape stays until the property's name is known, so «Video de la propiedad» never paints first.
  if (state.status === 'loading' || (state.status === 'ok' && settled === false)) return <VideoSkeleton />
  if (state.status === 'error') {
    const gone = state.failure.code === 'not_found'
    return (
      <div className={WRAP}>
        <BackLink to={PROJECTS_PATH}>{PAGE.back}</BackLink>
        <EmptyState icon={gone ? 'house' : 'offline'} tone="muted" title={gone ? PAGE.notFound : PAGE.loadFailed} action={gone ? { label: PAGE.back, variant: 'outline', onClick: () => navigate(PROJECTS_PATH) } : { label: PAGE.retry, variant: 'outline', onClick: () => { void reload() } }} className="py-16" />
      </div>
    )
  }
  const p = title ? { ...state.project, title } : state.project
  // STU-UX-NAV: a first video being made opens the one progress screen (the one she saw after GENERAR); a draft opens its request.
  const elsewhere = projectRedirect(p)
  if (elsewhere) return <Navigate to={elsewhere} replace />
  switch (pageState(p)) {
    case 'delivered': return <Delivered project={p} ctx={ctx} company={accountKey.startsWith('inm_')} companyName={companyName} reload={reload} />
    case 'failed': return <Failed project={p} ctx={ctx} now={Date.now()} />
    case 'working': return <Waiting project={p} />
    case 'cancelled':
      return (
        <div className={WRAP}>
          <BackLink to={PROJECTS_PATH}>{PAGE.back}</BackLink>
          <Title>{p.title}</Title>
          <p className="mt-2"><span className="rounded-full bg-surface-muted px-3 py-1 font-sans text-xs font-medium uppercase tracking-[1px] text-ink-secondary">{CANCELLED.chip}</span></p>
          <section className={`${CARD} mt-6 px-6 py-10 text-center`}><h2 className="font-serif text-[28px] font-normal leading-9 text-ink">{CANCELLED.title}</h2><p className="mt-3 font-sans text-lg text-ink-secondary">{CANCELLED.line}</p></section>
        </div>
      )
    default:
      return (
        <div className={WRAP}>
          <BackLink to={PROJECTS_PATH}>{PAGE.back}</BackLink>
          <EmptyState icon="offline" tone="muted" title={PAGE.loadFailed} action={{ label: PAGE.retry, variant: 'outline', onClick: () => { void reload() } }} className="py-16" />
        </div>
      )
  }
}
