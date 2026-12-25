// STU-UX-NAV — «Tus proyectos recientes» on the Estudio home (concept w-ea-crear / m-w-ea-crear): her three latest projects, each named
// after its property, with its state («Lista · hace 2 horas», «Generando tu video»), and «Ver todos» to Mis proyectos. A video being
// made is one tap away from its progress screen (the project page opens it). Drawn only when she has a project; any failure just
// leaves the home without it. The drawing's progress bar under «Generando tu video» is left out: the list does not know the step.
// STU-RETRY: while the list and its property names are read, the three cards' shimmering shape (RecentSkeleton) holds the place, and
// the cards paint only once every name is known, so «Video de la propiedad» never shows first. A failed card's photo is washed in the
// alert's soft pink under the warning, as w-ea-proyectos draws it.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, LoaderCircle, Play } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import { listProjects, type ProjectRow } from './projectsApi'
import { agoWords, cardState, isRedoing, type CardState } from './projectsLib'
import { LIST, PROJECTS_PATH, projectPath } from './projectsWords'
import { loadListingTitle, useListingInfo } from './useListingCover'
import { RecentSkeleton } from '../skeletons'

export const RECENT = { title: 'Tus proyectos recientes', all: 'Ver todos' }
const DOT: Record<CardState, string> = { ready: 'bg-secondary', running: 'bg-secondary', failed: 'bg-error', cancelled: 'bg-ink-tertiary', draft: 'bg-ink-tertiary' }

function Row({ p, name, now }: { p: ProjectRow; name: string; now: number }) {
  const { cover } = useListingInfo(p.listingId)
  const state = cardState(p)
  const label = state === 'running' ? (isRedoing(p) ? 'Rehaciendo tu video' : LIST.state.running) : LIST.state[state]
  const ago = agoWords(p.updatedAtMs, now)
  const faded = state === 'running' || state === 'failed'
  return (
    <li className="min-w-0">
      <Link to={projectPath(p.projectId)} aria-label={LIST.openProject(name)} className={`flex h-full gap-4 rounded-[20px] bg-white p-3 shadow-light transition-shadow hover:shadow-md ${FOCUS_RING}`}>
        <span className={`relative block h-[112px] w-[90px] shrink-0 overflow-hidden rounded-2xl ${state === 'failed' ? 'bg-red-soft' : 'bg-green-soft'}`}>
          {cover && <img src={cover} alt="" loading="lazy" className={`h-full w-full object-cover ${faded ? 'opacity-40' : ''}`} />}
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
            {state === 'ready' && p.kind !== 'images' && <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-secondary"><Play className="h-4 w-4 fill-current" /></span>}
            {state === 'running' && <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-secondary"><LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" /></span>}
            {state === 'failed' && <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-error-strong"><AlertTriangle className="h-5 w-5" /></span>}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1">
          <span className="line-clamp-2 font-sans text-lg font-medium leading-6 text-ink">{name}</span>
          <span className="block font-sans text-sm leading-5 text-ink-secondary">{LIST.kind[p.kind] ?? LIST.kind.video}</span>
          <span className="flex items-start gap-2 font-sans text-sm font-medium leading-5 text-ink">
            <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[state]}`} />
            <span>{label}{state !== 'running' && ago ? ` · ${ago}` : ''}</span>
          </span>
          <span className="mt-0.5 inline-flex w-fit items-center rounded-full bg-surface-muted px-2.5 py-0.5 font-sans text-xs font-medium text-ink">{LIST.via[p.via] ?? LIST.via.direct}</span>
        </span>
      </Link>
    </li>
  )
}

export default function RecentProjects({ uid, accountKey }: { uid: string; accountKey: string }) {
  // null while reading: the list, then the property name of each card (so a card never repaints with another title).
  const [rows, setRows] = useState<Array<{ p: ProjectRow; name: string }> | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let stopped = false
    void (async () => {
      const out = await listProjects({ uid, accountKey }).catch(() => null)
      if (!out || !out.ok) { if (!stopped) setRows([]); return }
      const top = out.projects.slice(0, 3)
      const named = await Promise.all(top.map(async (p) => ({ p, name: (p.listingId ? await loadListingTitle(p.listingId).catch(() => null) : null) ?? p.title })))
      if (!stopped) { setNow(Date.now()); setRows(named) }
    })()
    return () => { stopped = true }
  }, [uid, accountKey])
  if (rows === null) return <RecentSkeleton />
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="estudio-recientes" className="mt-10">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="estudio-recientes" className="font-serif text-[22px] font-normal leading-7 text-ink">{RECENT.title}</h2>
        <Link to={PROJECTS_PATH} className={`rounded font-sans text-base font-medium text-secondary hover:underline ${FOCUS_RING}`}>{RECENT.all}</Link>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        {rows.map(({ p, name }) => <Row key={p.projectId} p={p} name={name} now={now} />)}
      </ul>
    </section>
  )
}
