// PRO-15 (F57 w-resumen-gratis) — the Resumen of a Gratis inmobiliaria, at /app
// in place of the business Resumen while `webNegocioFree` is on: the plan in
// words with ACTIVAR NEGOCIO (the website may sell, ADR-099), the owners asking
// for help, her page with its QR, and her inmobiliaria's three most-shown
// available listings with their own 30 days (free for everyone). Grupos and
// Analítica are locked in the menu, Equipo is open. Nothing is bought here.
//
// A part whose read failed or is empty is left out — never a zero for "unknown".
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, CircleCheck, QrCode } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useTuPaginaAccess } from '@/app/features/tuPagina/hooks/useTuPaginaAccess'
import { listCompanyListings, loadRows, type Row } from '@/app/features/negocio/services/negocioService'
import { firstName, greeting } from '@/app/features/negocio/lib/negocioNumbers'
import { publicPagesService } from '@/app/features/companyPages/services/publicPagesService'
import { companyPath } from '@/app/features/companyPages/lib/publicPages'
import { ActivarLink } from '../components/GratisParts'
import TopRowsTable from '../components/TopRowsTable'
import { G } from '../gratisWords'
import { W, topRows } from '../negocioFreeWords'
import { IconBubble, LINK_CARD, LeadsCard, LoadFailed } from '../components/ResumenParts'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
/** At most this many of her listings are read for the three rows. */
const MAX_READ = 40

export default function ResumenGratisPage({ inmId, inmName }: { inmId: string; inmName: string }) {
  const name = useAuthStore((s: { user: { name?: string } | null }) => s.user?.name ?? '')
  const hello = firstName(name)
  useSetPageMeta({ title: hello ? `${greeting()}, ${hello}` : greeting(), subtitle: G.planSubtitle(inmName) })
  return (
    <div className={`${PAGE} flex flex-col gap-4`} data-testid="resumen-gratis">
      <PlanCard />
      <div className="grid gap-4 lg:grid-cols-2 empty:hidden">
        <LeadsCard tone="green" />
        <PageCard inmId={inmId} />
      </div>
      <Listings inmId={inmId} />
    </div>
  )
}

/** «Plan Gratis · 1 lugar, lo usas tú» and what Negocio adds, with ACTIVAR NEGOCIO. */
function PlanCard() {
  return (
    <section aria-label="Tu plan" className="flex min-w-0 flex-col gap-4 rounded-[20px] bg-green-soft px-5 py-4 sm:flex-row sm:items-center">
      <span className="flex min-w-0 flex-1 items-center gap-3.5">
        <IconBubble white><CircleCheck className="h-5 w-5" /></IconBubble>
        <span className="min-w-0">
          <span className="block font-sans text-base font-medium text-ink">{G.planTitle}</span>
          <span className="block text-[15px] text-ink">{G.planLine}</span>
        </span>
      </span>
      <ActivarLink className="w-full shrink-0 sm:w-auto" />
    </section>
  )
}

/** «oqupa.com/tangarara · Tu página, con tu mapa y tu QR» — once her page has its address. */
function PageCard({ inmId }: { inmId: string }) {
  const access = useTuPaginaAccess()
  const [path, setPath] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void publicPagesService.getCompany(inmId).then((c) => { if (live) setPath(c ? companyPath(c) : null) }).catch(() => {})
    return () => { live = false }
  }, [inmId])
  if (!path) return null
  return (
    <Link to={access.status === 'on' ? '/app/pagina' : path} className={LINK_CARD}>
      <IconBubble><QrCode className="h-5 w-5" /></IconBubble>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-sans text-base font-medium text-ink">{`oqupa.com${path}`}</span>
        <span className="block text-[15px] text-ink-secondary">{G.pageLine}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
    </Link>
  )
}

type View = { kind: 'loading' } | { kind: 'error' } | { kind: 'none' } | { kind: 'ready'; rows: Row[]; total: number }

/** «Tus propiedades · últimos 30 días»: three of her available listings, most shown first. */
function Listings({ inmId }: { inmId: string }) {
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    setView({ kind: 'loading' })
    void (async () => {
      const listed = await listCompanyListings(inmId)
      if (!listed.ok) throw new Error('list')
      const open = listed.listings.filter((l) => l.status === 'active')
      if (open.length === 0) return { kind: 'none' } as View
      const rows = await loadRows(open.slice(0, MAX_READ), true)
      return { kind: 'ready', rows: topRows(rows), total: listed.listings.length } as View
    })()
      .then((v) => { if (live) setView(v) })
      .catch(() => { if (live) setView({ kind: 'error' }) })
    return () => { live = false }
  }, [inmId, attempt])

  if (view.kind === 'none') return null
  if (view.kind === 'error') return <LoadFailed onRetry={() => setAttempt((n) => n + 1)} />
  return (
    <section aria-label={W.ownTitle} className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">{W.ownTitle}</h2>
        {view.kind === 'ready' && (
          <Link to="/app/listings" className={`rounded-sm font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}>
            {W.seeAll(view.total)}
          </Link>
        )}
      </div>
      <TopRowsTable rows={view.kind === 'ready' ? view.rows : null} />
    </section>
  )
}
