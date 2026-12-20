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
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Building2, ChevronRight, IdCard, Inbox } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useAsesorProfileAccess } from '@/app/features/asesorProfile/asesorProfileSwitch'
import { useAvailableLeads, useClaimStatus } from '@/hooks/useRealtorLeads'
import { useUserListingsWithProperties } from '@/hooks/useListings'
import { DataRow, DataTable, TableLoadingRows } from '@/app/components/ui/DataTable'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { STATUS_DOT, statusLabel } from '@/app/components/ui/StatusChip'
import { thumbnail } from '@/lib/imageUrl'
import { fmt } from '@/app/features/analytics/words'
import { getAgenda, type AgendaVisit } from '@/app/features/visitas/visitasService'
import { buyer, reminderWhen, todayKey } from '@/app/features/visitas/visitasWords'
import { loadRows, LOAD_FAILED, type Row } from '@/app/features/negocio/services/negocioService'
import { chipStatus, firstName, greeting, isRowStatus } from '@/app/features/negocio/lib/negocioNumbers'
import { placeLine, priceLine } from '@/app/features/negocio/lib/rowWords'
import { publicPagesService } from '@/app/features/companyPages/services/publicPagesService'
import { asesorPath } from '@/app/features/companyPages/lib/publicPages'
import { useInmobiliariaCreateOn, useMembershipJoinOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import { JOIN_PATH, W, leadsTitle, nextVisitOf, topRows, usedLine } from '../negocioFreeWords'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
const LINK_CARD = `${CARD} flex min-h-[88px] items-center gap-3.5 px-5 py-4 transition-colors hover:bg-surface-muted ${FOCUS_RING}`
/** A visit is read two weeks ahead (the most visit.agenda gives in one read). */
const AHEAD_DAYS = 14
/** At most this many of his listings are read for the three rows. */
const MAX_READ = 40

const feminine = (type: string | null) => type !== 'departamento' && type !== 'terreno' && type !== 'local'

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

function IconBubble({ children, white = false }: { children: ReactNode; white?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex size-11 shrink-0 items-center justify-center rounded-[12px] ${white ? 'bg-white text-ink' : 'bg-green-soft text-green-d'}`}>
      {children}
    </span>
  )
}

/** «2 dueños piden ayuda en Castilla · Usaste 0 de 1 este mes», VER — only while someone is asking. */
function LeadsCard() {
  const leads = useAvailableLeads(true)
  const claim = useClaimStatus()
  const list = leads.data ?? []
  if (list.length === 0) return null
  const districts = list.map((l) => l.property?.location?.distrito ?? '')
  return (
    <Link to="/app/leads" className={`flex min-h-[88px] min-w-0 items-center gap-3.5 rounded-[20px] bg-orange-soft px-5 py-4 transition-colors hover:brightness-[0.98] ${FOCUS_RING}`}>
      <IconBubble white><Inbox className="h-5 w-5" /></IconBubble>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium text-ink">{leadsTitle(list.length, districts)}</span>
        <span className="block text-[15px] text-ink">{usedLine(claim.limit - claim.remaining, claim.limit)}</span>
      </span>
      <span className="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white">{W.see}</span>
    </Link>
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

  const columns = [W.colProperty, W.colStatus, W.colShown, W.colSeen, W.colWhatsapp]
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
      <DataTable label="Tus propiedades" columns={columns}>
        {view.kind === 'loading' ? <TableLoadingRows columns={columns.length} rows={3} /> : view.rows.map((r) => (
          <DataRow key={r.id} label={`${placeLine(r)}, ${priceLine(r)}`} onOpen={() => window.open(`/property/${r.id}`, '_blank', 'noopener')}>
            <td>
              <span className="flex min-w-[220px] items-center gap-3 py-2">
                {r.photoKey
                  ? <img src={thumbnail(r.photoKey)} alt="" className="h-12 w-16 shrink-0 rounded-[9px] object-cover" />
                  : <span aria-hidden="true" className="h-12 w-16 shrink-0 rounded-[9px] bg-surface-strong" />}
                <span className="min-w-0">
                  <span className="block font-sans font-bold text-ink">{priceLine(r)}</span>
                  <span className="block text-sm text-ink-secondary">{placeLine(r)}</span>
                </span>
              </span>
            </td>
            <td className="whitespace-nowrap">
              <span className="inline-flex items-center gap-2 font-sans text-sm font-medium uppercase tracking-[0.6px]">
                <span aria-hidden="true" className={`size-[9px] rounded-full ${STATUS_DOT[chipStatus(r.status)]}`} />
                {statusLabel(chipStatus(r.status), feminine(r.propertyType) ? 'f' : 'm')}
              </span>
            </td>
            {(['shown', 'seen', 'whatsapp'] as const).map((k) => {
              const v = r.numbers ? r.numbers.totals[k] : null
              return (
                <td key={k} className="font-medium tabular-nums">
                  {v === null ? <span className="text-ink-tertiary">—</span> : fmt(v)}
                </td>
              )
            })}
          </DataRow>
        ))}
      </DataTable>
    </section>
  )
}

/** COV-07 (w-resumen-indep-error, F85): the table's title, and in its place one card — the (!), the words, REINTENTAR. */
function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <section aria-label={W.ownTitle} className="flex flex-col gap-2.5">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">{W.ownTitle}</h2>
      <div data-load-failed="" role="alert" className="flex flex-col gap-3 rounded-[20px] border border-border bg-white px-5 py-4 shadow-light sm:flex-row sm:items-center sm:gap-4">
        <span className="flex min-w-0 flex-1 items-center gap-3.5">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-red-soft text-error">
            <AlertCircle className="h-5 w-5" />
          </span>
          <span className="min-w-0 font-sans text-base text-ink">{LOAD_FAILED}</span>
        </span>
        <Button variant="outline" size="sm" onClick={onRetry} className="w-full sm:w-auto">Reintentar</Button>
      </div>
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
