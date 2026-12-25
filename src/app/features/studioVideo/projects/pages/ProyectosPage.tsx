// STU-WEB-PROJ — «Mis proyectos» (concept w-ea-proyectos): the account's Estudio projects as cards with the state of each
// (Lista · hace 2 días / Generando tu video / No se completó · ayer / Borrador), filter chips with counts and a name search.
// The Propiedad / IA usada / Fecha menus of the drawing are left for the item that adds the other project kinds.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Heart, LoaderCircle, Play, Search } from 'lucide-react'
import EmptyState, { SHIMMER } from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { listProjects, type ProjectRow } from '../projectsApi'
import { CHIP_ORDER, agoWords, cardState, chipCounts, filterProjects, isRedoing, type CardState, type ChipKey } from '../projectsLib'
import { CREATE_PATH, LIST, projectPath } from '../projectsWords'
import { cachedListingTitle, useListingInfo } from '../useListingCover'
import EstudioTabs from '../../request/EstudioTabs'
import SaldoPill from '../../request/SaldoPill'
import { ProyectosSkeleton } from '../../skeletons'

const PAGE = 'mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
export const LIST_POLL_MS = 15000

const DOT: Record<CardState, string> = { ready: 'bg-secondary', running: 'bg-secondary', failed: 'bg-error', cancelled: 'bg-ink-tertiary', draft: 'bg-ink-tertiary' }

function Card({ p, now }: { p: ProjectRow; now: number }) {
  // STU-UX-NAV: named after its property («Casa en Castilla»), as drawn; the stored title until the name is read.
  const { cover, title, settled } = useListingInfo(p.listingId)
  const name = title ?? p.title
  const naming = settled === false // STU-RETRY: a title bar until the name is read, never «Video de la propiedad» first
  const state = cardState(p)
  const redoing = isRedoing(p)
  const label = state === 'running' ? (redoing ? 'Rehaciendo tu video' : LIST.state.running) : LIST.state[state]
  const ago = agoWords(p.updatedAtMs, now)
  const faded = state === 'running' || state === 'failed'
  const tall = p.kind !== 'images' && p.shape === 'vertical'
  const kindLine = p.kind !== 'images' && p.shape ? `${LIST.shapeLine[p.shape]}${state === 'ready' && p.durationSec ? ` · ${p.durationSec} s` : ''}` : (LIST.kind[p.kind] ?? LIST.kind.video)
  return (
    <li>
      <Link to={projectPath(p.projectId)} aria-label={LIST.openProject(name)} className={`block rounded-[20px] bg-white p-3 shadow-light transition-shadow hover:shadow-md ${FOCUS_RING}`}>
        <span data-testid="thumb" data-shape={tall ? 'vertical' : 'landscape'} className="relative block aspect-[16/9] overflow-hidden rounded-[14px] bg-green-soft">
          {/* STU-SHAPE-WEB: a vertical video is its own 9:16 frame on the blurred sides of the same picture; a horizontal one fills the card. */}
          {tall && cover && <img src={cover} alt="" aria-hidden="true" loading="lazy" className={`absolute inset-0 h-full w-full scale-110 object-cover blur-xl ${faded ? 'opacity-40' : ''}`} />}
          {cover && <img src={cover} alt="" loading="lazy" className={tall ? `relative mx-auto h-full aspect-[9/16] object-cover ${faded ? 'opacity-40' : ''}` : `h-full w-full object-cover ${faded ? 'opacity-40' : ''}`} />}
          {state === 'failed' && <span aria-hidden="true" className="absolute inset-0 bg-red-soft/70" />}
          {p.favorite && <span role="img" aria-label="Favorito" className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-secondary"><Heart className="h-[18px] w-[18px] fill-current" /></span>}
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
            {state === 'ready' && p.kind !== 'images' && <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-secondary shadow-light"><Play className="h-5 w-5 fill-current" /></span>}
            {state === 'running' && <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-secondary"><LoaderCircle className="h-6 w-6 animate-spin motion-reduce:animate-none" /></span>}
            {state === 'failed' && <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-error-strong"><AlertTriangle className="h-6 w-6" /></span>}
          </span>
        </span>
        <span className="mt-3 block px-1">
          {naming ? <span data-testid="card-naming" aria-hidden="true" className="flex h-7 items-center"><span className={`block h-5 w-[70%] rounded-md ${SHIMMER}`} /></span> : <span className="block font-serif text-xl font-normal leading-7 text-ink">{name}</span>}
          <span className="block font-sans text-sm leading-5 text-ink-secondary">{kindLine}</span>
          <span className="mt-1.5 flex items-center gap-2 font-sans text-sm font-medium leading-5 text-ink">
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[state]}`} />
            <span>{label}{state !== 'running' && ago ? ` · ${ago}` : ''}</span>
          </span>
          <span className="mt-2 inline-flex items-center rounded-full bg-surface-muted px-2.5 py-0.5 font-sans text-xs font-medium text-ink">{LIST.via[p.via] ?? LIST.via.direct}</span>
        </span>
      </Link>
    </li>
  )
}

export default function ProyectosPage({ uid, accountKey }: { uid: string; accountKey: string }) {
  const [rows, setRows] = useState<ProjectRow[] | 'error' | null>(null)
  const [chip, setChip] = useState<ChipKey>('all')
  const [q, setQ] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const navigate = useNavigate()

  const load = useCallback(async () => {
    const out = await listProjects({ uid, accountKey })
    setNow(Date.now())
    setRows((prev) => (out.ok ? out.projects : Array.isArray(prev) ? prev : 'error'))
  }, [uid, accountKey])
  useEffect(() => { void load() }, [load])

  const working = Array.isArray(rows) && rows.some((r) => r.status === 'running')
  useEffect(() => {
    if (!working) return
    const t = setInterval(() => { void load() }, LIST_POLL_MS)
    return () => clearInterval(t)
  }, [working, load])

  const list = Array.isArray(rows) ? rows : []
  const counts = useMemo(() => chipCounts(list), [rows]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => filterProjects(list, chip, q, (r) => cachedListingTitle(r.listingId) ?? r.title), [rows, chip, q]) // eslint-disable-line react-hooks/exhaustive-deps

  // STU-UX-NAV: the Crear / Mis proyectos switch and TU SALDO stay at the top, as on Crear (w-ea-proyectos draws no page title; the
  // heading is kept for screen readers). While loading: the page's own skeleton.
  const head = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><EstudioTabs current="proyectos" /><SaldoPill accountKey={accountKey} /></div>
      <h1 className="sr-only">{LIST.title}</h1>
    </>
  )
  if (rows === null) return <ProyectosSkeleton />
  if (rows === 'error') {
    return (
      <div className={PAGE}>
        {head}
        <EmptyState icon="offline" tone="muted" title={LIST.loadFailed} action={{ label: LIST.retry, variant: 'outline', onClick: () => { setRows(null); void load() } }} className="py-16" />
      </div>
    )
  }
  if (rows.length === 0) {
    return (
      <div className={PAGE}>
        {head}
        <EmptyState icon="house" title={LIST.empty} action={{ label: LIST.emptyAction, onClick: () => navigate(CREATE_PATH) }} className="py-16" />
      </div>
    )
  }

  return (
    <div className={PAGE}>
      {head}
      <div role="tablist" aria-label={LIST.title} className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 py-1.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {CHIP_ORDER.map((c) => {
          const on = c === chip
          return (
            <button key={c} type="button" role="tab" aria-selected={on} onClick={() => setChip(c)}
              className={`inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 font-sans text-sm font-medium sm:h-9 ${FOCUS_RING} ${on ? 'bg-secondary text-white' : 'bg-white text-ink shadow-light hover:bg-green-soft'}`}>
              {LIST.chips[c]}<span className={on ? 'text-white/85' : 'text-ink-secondary'}>{counts[c]}</span>
            </button>
          )
        })}
      </div>
      <label className="relative mt-3 block">
        <span className="sr-only">{LIST.search}</span>
        <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={LIST.search}
          className={`h-12 w-full rounded-full border border-separator bg-white pl-12 pr-4 font-sans text-base text-ink placeholder:text-ink-secondary ${FOCUS_RING}`} />
      </label>
      {shown.length === 0 ? (
        <p className="mt-10 text-center font-sans text-base text-ink-secondary">{LIST.nothingFound}</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((p) => <Card key={p.projectId} p={p} now={now} />)}
        </ul>
      )}
    </div>
  )
}
