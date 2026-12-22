// PRO-14 — an independent asesor's Resumen (concept F45 w-resumen-indep), at
// /app in place of the old Mi panel while `webNegocioFree` is on: the owners
// asking for an asesor and how many he used this month, his next visit, his
// available listings with their own last 30 days (free for everyone, spec 03
// §6.2), his profile link and «Unirme a una inmobiliaria». Nothing is sold
// here: the website sells Negocio only on the locked pages (PRO-15).
//
// Every number is his own and read as himself: the leads and his monthly
// count as Oportunidades reads them, two weeks of his agenda (visit.agenda),
// his listings and their ownerListingAnalytics (the rules open only his own).
// A part whose read failed or is empty is left out — never a zero for "unknown".
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, ChevronRight, IdCard } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useAsesorProfileAccess } from '@/app/features/asesorProfile/asesorProfileSwitch'
import { useUserListingsWithProperties } from '@/hooks/useListings'
import { FOCUS_RING } from '@/app/components/ui/states'
import { thumbnail } from '@/lib/imageUrl'
import { getAgenda, type AgendaVisit } from '@/app/features/visitas/visitasService'
import { buyer, reminderWhen, todayKey } from '@/app/features/visitas/visitasWords'
import { loadRows, type Row } from '@/app/features/negocio/services/negocioService'
import { firstName, greeting, isRowStatus } from '@/app/features/negocio/lib/negocioNumbers'
import { publicPagesService } from '@/app/features/companyPages/services/publicPagesService'
import { asesorPath } from '@/app/features/companyPages/lib/publicPages'
import { useInmobiliariaCreateOn, useMembershipJoinOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import TopRowsTable from '../components/TopRowsTable'
import { IconBubble, LINK_CARD, LeadsCard, LoadFailed } from '../components/ResumenParts'
import { JOIN_PATH, W, nextVisitOf, topRows } from '../negocioFreeWords'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
/** A visit is read two weeks ahead (the most visit.agenda gives in one read). */
const AHEAD_DAYS = 14
/** At most this many of his listings are read for the three rows. */
const MAX_READ = 40

export default function ResumenIndepPage() {
  const user = useAuthStore((s: { user: { id?: string; name?: string } | null }) => s.user)
  const uid = user?.id ?? ''
  const hello = firstName(user?.name ?? '')
  useSetPageMeta({ title: hello ? `${greeting()}, ${hello}` : greeting(), subtitle: W.planLine })

  return (
    <div className={`${PAGE} flex flex-col gap-4`} data-testid="resumen-indep">
      <div className="grid gap-4 lg:grid-cols-2 empty:hidden">
        <LeadsCard />
        {uid && <NextVisitCard uid={uid} />}
      </div>
      {uid && <OwnListings uid={uid} />}
      <div className="grid gap-4 lg:grid-cols-2 empty:hidden">
        {uid && <ProfileCard uid={uid} />}
        <JoinCard />
      </div>
    </div>
  )
}

/** «Tu próxima visita · Mañana, 17:00 · Rosa Medina» with the listing — only when one is coming. */
function NextVisitCard({ uid }: { uid: string }) {
  const [visit, setVisit] = useState<AgendaVisit | null>(null)
  useEffect(() => {
    let live = true
    const now = new Date()
    void getAgenda(uid, todayKey(now), AHEAD_DAYS)
      .then((out) => { if (live && out.ok) setVisit(nextVisitOf(out.agenda.visits, new Date())) })
      .catch(() => {})
    return () => { live = false }
  }, [uid])
  if (!visit) return null
  const when = reminderWhen(visit.start, new Date())
  const who = buyer(visit)
  return (
    <Link to="/app/visitas" className={LINK_CARD}>
      {visit.listing.photo
        ? <img src={thumbnail(visit.listing.photo)} alt="" className="size-14 shrink-0 rounded-[12px] object-cover" />
        : <span aria-hidden="true" className="size-14 shrink-0 rounded-[12px] bg-surface-strong" />}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-ink-secondary">{W.nextVisit}</span>
        <span className="block truncate font-sans text-base font-medium text-ink">{`${when} · ${who}`}</span>
        {visit.listing.title && <span className="block truncate text-[15px] text-ink-secondary">{visit.listing.title}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
    </Link>
  )
}

type RowsView = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; rows: Row[] }

/** «Tus propiedades · últimos 30 días»: three of his available listings, most shown first. */
function OwnListings({ uid }: { uid: string }) {
  const listings = useUserListingsWithProperties(uid)
  const all = useMemo(() => listings.data ?? [], [listings.data])
  const available = useMemo(
    () => all.filter(({ listing }) => isRowStatus(listing.status) && listing.status === 'active').slice(0, MAX_READ)
      .map(({ listing }) => ({ id: listing.id, status: 'active' as const, aTuCargo: true })),
    [all],
  )
  const [view, setView] = useState<RowsView>({ kind: 'loading' })
  const key = available.map((l) => l.id).join(',')
  const ready = !!listings.data
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!ready || available.length === 0) return
    let live = true
    setView({ kind: 'loading' })
    loadRows(available, true)
      .then((rows) => { if (live) setView({ kind: 'ready', rows: topRows(rows) }) })
      .catch(() => { if (live) setView({ kind: 'error' }) })
    return () => { live = false }
    // `key` names the same listings as `available`: a new array with the same ids reads nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key, attempt])
  const load = () => setAttempt((n) => n + 1)

  if (listings.isError) return <LoadFailed onRetry={() => void listings.refetch?.()} />
  if (listings.data && available.length === 0) return null
  if (view.kind === 'error') return <LoadFailed onRetry={load} />

  return (
    <section aria-label={W.ownTitle} className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">{W.ownTitle}</h2>
        {listings.data && (
          <Link to="/app/listings" className={`rounded-sm font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}>
            {W.seeAll(all.length)}
          </Link>
        )}
      </div>
      <TopRowsTable rows={view.kind === 'ready' ? view.rows : null} />
    </section>
  )
}

/** «oqupa.com/a/miguel-castro · Tu perfil, con tu mapa y tu QR» — once his public profile has its address. */
function ProfileCard({ uid }: { uid: string }) {
  const on = useCapabilitySwitch('asesorProfiles')
  const [slug, setSlug] = useState<string | null>(null)
  useEffect(() => {
    if (!on) return
    let live = true
    void publicPagesService.getProfile(uid).then((p) => { if (live) setSlug(p?.slug ?? null) }).catch(() => {})
    return () => { live = false }
  }, [on, uid])
  // PRO-16: with Tu perfil y QR on, this card opens it (his page is one tap away from there).
  const editable = useAsesorProfileAccess() === 'on'
  if (!on || !slug) return null
  return (
    <Link to={editable ? '/app/perfil' : asesorPath(slug)} className={LINK_CARD}>
      <IconBubble><IdCard className="h-5 w-5" /></IconBubble>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-sans text-base font-medium text-ink">{`oqupa.com${asesorPath(slug)}`}</span>
        <span className="block text-[15px] text-ink-secondary">{W.profileLine}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
    </Link>
  )
}

/** «Unirme a una inmobiliaria» — while there is a page to ask from (ACC-05's Pedir entrar). */
function JoinCard() {
  const join = useMembershipJoinOn()
  const create = useInmobiliariaCreateOn()
  if (!join || !create) return null
  return (
    <Link to={JOIN_PATH} className={LINK_CARD}>
      <IconBubble><Building2 className="h-5 w-5" /></IconBubble>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium text-ink">{W.join}</span>
        <span className="block text-[15px] text-ink-secondary">{W.joinLine}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
    </Link>
  )
}
