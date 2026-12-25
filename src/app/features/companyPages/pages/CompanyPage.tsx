// DISC-25 — an inmobiliaria's page is its website on Oqupa (concept w-store,
// w-x-storeteam, w-x-storeabout; phone m-w-store-ios): cover, logo, name,
// Verificada, its counts, its link and QR; Propiedades with its own map, Su
// equipo, and Sobre la inmobiliaria with the RUC check and «Reportar esta
// página». The page, its list, map, link and QR are free forever; the cover,
// Su equipo and Modo vitrina are the Negocio extras (spec 03 §6.2), so a
// lapsed plan only hides those. Behind the `companyPages` switch.
//
// PRO-11 (behind `webProfileStates` too): no listings yet shows «Aún no publica
// propiedades» with no map and no zero counts (w-store-empty); a link to an
// inmobiliaria that closed shows «Esta inmobiliaria ya no está en Oqupa» with
// VER INMOBILIARIAS (w-gone-agency). A lapsed plan keeps its page, so it never
// lands there.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { SkeletonBlock } from '@/app/components/ui/EmptyState'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { BadgeCheck, Map as MapIcon, Share2 } from 'lucide-react'
import NotFoundPage from '@/pages/NotFoundPage'
import Avatar from '@/app/components/ui/Avatar'
import Button from '@/app/components/ui/Button'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import { ListingTileSkeleton } from '@/app/components/ui/ListingTile'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'
import { FOCUS_RING } from '@/app/components/ui/states'
import ExplorarListCard from '@/components/explore/explorar/ExplorarListCard'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { useDistrictNames } from '@/app/features/inmobiliaria/lib/officialDistricts'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { profilePhoto, fullSize } from '@/lib/imageUrl'
import type { ListingWithProperty } from '@/types/explore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { FollowButton } from '@/app/features/directory/DirectoryPage'
import { useFollowTarget } from '@/app/features/directory/useFollowTarget'
import { usePhoneProfiles } from '../lib/phoneProfiles'
import { useCompanyPage, type CompanyRoute } from '../hooks/useCompanyPage'
import { NoListingsYet, PageGone } from '../components/ProfileStates'
import ShareCompanyDialog from '../components/ShareCompanyDialog'
import ReportPageButton from '../components/ReportPageButton'
import { boundsOf } from '../lib/mapBounds'
import { arrivedFromQr } from '@/app/features/tuPagina/lib/tuPagina'
import {
  asesorPath, asesoresWord, companyPath, displayAddress, fromCompanyState, operationsWord, placesLine, propertiesWord, siteOrigin,
  initialsName, type AsesorProfile, type CompanyFeed, type PublicCompany,
} from '../lib/publicPages'

const ExploreMap = lazy(() => import('@/components/explore/ExploreMap'))

type Tab = 'propiedades' | 'equipo' | 'sobre'
type Op = 'todas' | 'venta' | 'alquiler'

const chip = (on: boolean) => `${CHIP} ${FOCUS_RING} ${on ? CHIP_ON : CHIP_IDLE}`
const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'

/** `oqupa.com/<slug>` */
export function CompanyBySlugPage({ slug: fixed }: { slug?: string } = {}) {
  const { slug = '' } = useParams()
  return <CompanyPage route={{ slug: fixed ?? slug }} />
}
/** `/inmobiliaria/<id>` — goes to the page's address when it has one. */
export function CompanyByIdPage() {
  const { inmId = '' } = useParams()
  return <CompanyPage route={{ inmId }} />
}

function CompanyPage({ route }: { route: CompanyRoute }) {
  const page = useCompanyPage(route)
  const states = useCapabilitySwitchState('webProfileStates') === true
  if (page.status === 'redirect') return <Navigate to={page.to + window.location.search} replace />
  if (page.status === 'not_found') return states && page.gone ? <PageGone kind={page.gone} /> : <NotFoundPage />
  if (page.status === 'error') {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 pt-20 text-center">
        <p className="font-serif text-[22px] text-ink">No pudimos abrir esta página.</p>
        <Button variant="outline" onClick={page.retry}>Reintentar</Button>
      </div>
    )
  }
  if (page.status === 'loading') return <CompanySkeleton />
  return <CompanyView company={page.company} feed={page.feed} items={page.items} team={page.team} states={states} />
}

function CompanySkeleton() {
  return (
    <div className="min-h-screen bg-background pt-20" aria-busy="true">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4">
          <SkeletonBlock as="div" className="h-[88px] w-[88px] rounded-[16px]" />
          <SkeletonBlock as="div" className="h-8 w-56 rounded" />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <ListingTileSkeleton key={i} />)}
        </div>
      </div>
    </div>
  )
}

function CompanyView({ company, feed, items, team, states }: {
  company: PublicCompany; feed: CompanyFeed; items: ListingWithProperty[]; team: AsesorProfile[] | null; states: boolean
}) {
  const origin = siteOrigin()
  const [params, setParams] = useSearchParams()
  const [shareOpen, setShareOpen] = useState(false)
  const teamShown = feed.extras && !!team && team.length > 0
  const asked = params.get('ver')
  const tab: Tab = asked === 'sobre' ? 'sobre' : asked === 'equipo' && teamShown ? 'equipo' : 'propiedades'
  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params)
    if (t === 'propiedades') next.delete('ver')
    else next.set('ver', t)
    setParams(next, { replace: true })
  }
  const places = useDistrictNames(company.districts, false).names // PE-06: any departamento
  const cover = feed.extras && company.coverKey ? fullSize(company.coverKey) : null
  const logo = company.logoKey ? profilePhoto(company.logoKey) : undefined

  // NEG-22: one visit to the page (and whether it came from the printed QR) for
  // «Tu página y QR». Loaded only here; never blocks or changes the page.
  const arrivedQr = arrivedFromQr(`?${params.toString()}`)
  useEffect(() => {
    const qr = arrivedQr
    void import('@/app/features/tuPagina/services/tuPaginaService').then((m) => m.recordPageVisit(company.id, qr)).catch(() => {})
    // Once per page opening: how she arrived is read when the page first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company.id])

  useDocumentMeta({
    title: `${company.name} · Inmobiliaria en Oqupa`,
    description: company.about || `${propertiesWord(feed.listingCount)} de ${company.name} en Oqupa.`,
    url: `${origin}${companyPath(company)}`,
  })

  // A phone has room for the short words only (concept m-w-store-ios).
  const wide = useIsDesktop()
  // VAR-12: the drawn phone page — a 72 px logo on the cover, the counts alone on a line, one column.
  const phone = usePhoneProfiles()
  const follow = useFollowTarget('inmobiliaria', company.id)
  // PRO-11: nothing yet reads «Propiedades», never «Propiedades · 0» or «0 propiedades».
  const noneYet = states && items.length === 0
  const tabs = [
    { value: 'propiedades' as const, label: wide && !noneYet ? `Propiedades · ${items.length}` : 'Propiedades' },
    ...(teamShown ? [{ value: 'equipo' as const, label: wide ? `Equipo · ${team!.length}` : 'Equipo' }] : []),
    { value: 'sobre' as const, label: wide ? 'Sobre la inmobiliaria' : 'Sobre' },
  ]

  return (
    <div className="min-h-screen bg-background pb-16 pt-16 md:pt-20" data-testid="company-page" {...(phone ? { 'data-phone': '' } : {})}>
      {cover && (
        <div className={`w-full overflow-hidden bg-surface-muted ${phone ? 'h-[118px]' : 'h-[150px] sm:h-[200px]'}`}>
          <img src={cover} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Cabecera */}
        <div className={`flex flex-col gap-4 md:flex-row md:items-end md:justify-between ${cover ? 'pt-0' : 'pt-6 md:pt-8'}`}>
          <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-end md:gap-4">
            {/* Only the logo sits over the cover; the name stays on cream. */}
            <Avatar name={initialsName(company.name)} photoUrl={logo} size={phone ? 72 : 88} square className={`rounded-[16px]! border-4 ${phone ? 'border-background' : 'border-white shadow-card'} ${cover ? (phone ? '-mt-9' : '-mt-11') : ''}`} />
            <div className="min-w-0 pb-1">
              {(() => {
                const badge = company.rucVerified && (
                  <span className="inline-flex h-6 items-center gap-1 rounded-full bg-green-soft px-2.5 font-sans text-xs font-medium uppercase tracking-[0.6px] text-green-d">
                    <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5" /> Verificada
                  </span>
                )
                const name = <h1 className="font-serif text-[28px] font-normal leading-tight text-ink md:text-[32px]">{company.name}</h1>
                // Phone (m-w-store-ios): the name alone, then Verificada and the place on one line.
                if (phone) {
                  return (
                    <>
                      {name}
                      {(badge || places.length > 0) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {badge}
                          {places.length > 0 && <span className="font-sans text-sm text-ink-secondary">{placesLine(places)}</span>}
                        </div>
                      )}
                    </>
                  )
                }
                return <div className="flex flex-wrap items-center gap-x-3 gap-y-1">{name}{badge}</div>
              })()}
              <p data-testid="company-counts" className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-sans text-sm text-ink-secondary">
                {!phone && places.length > 0 && <span>{placesLine(places)}</span>}
                {!(states && feed.listingCount === 0) && (
                  <span><strong className="font-medium text-ink">{feed.listingCount}</strong> {feed.listingCount === 1 ? 'propiedad' : 'propiedades'}</span>
                )}
                {teamShown && <span><strong className="font-medium text-ink">{team!.length}</strong> {asesoresWord(team!.length).replace(/^\d+ /, '')}</span>}
                {!phone && <span className="break-all">{displayAddress(origin, company)}</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 md:pb-1">
            {company.whatsapp && (
              <a
                href={`https://wa.me/${company.whatsapp}?text=${encodeURIComponent(`Hola, vi la página de ${company.name} en Oqupa.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-secondary px-[18px] font-sans text-button-sm font-bold uppercase tracking-[1px] text-white hover:bg-green-d md:flex-none ${FOCUS_RING}`}
              >
                <WhatsAppGlyph size={18} /> WhatsApp
              </a>
            )}
            {phone && <FollowButton block name={company.name} following={follow.following} busy={follow.busy} onToggle={follow.toggle} />}
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              aria-label="Compartir el enlace y el QR de la página"
              className={`inline-flex h-[46px] min-w-[46px] cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-3 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary shadow-card inset-ring-1 inset-ring-border hover:bg-green-soft ${company.whatsapp ? '' : 'flex-1 md:flex-none'} ${FOCUS_RING}`}
            >
              <Share2 aria-hidden="true" className="h-[18px] w-[18px]" />
              <span className={company.whatsapp ? 'hidden lg:inline' : ''}>Compartir</span>
            </button>
          </div>
          {phone && follow.note && <p role="alert" className="font-sans text-sm text-error-strong">{follow.note}</p>}
        </div>

        <SegmentedControl
          label="Secciones de la página"
          options={tabs}
          value={tab}
          onChange={setTab}
          className={`mt-6 w-full ${tabs.length === 3 ? 'md:w-[520px]' : 'md:w-[380px]'}`}
        />

        <div className="mt-5">
          {tab === 'propiedades' && (noneYet ? <NoListingsYet /> : <CompanyListings company={company} items={items} phone={phone} />)}
          {tab === 'equipo' && teamShown && <CompanyTeam team={team!} />}
          {tab === 'sobre' && <CompanyAbout company={company} items={items} places={places} />}
        </div>
      </div>
      <ShareCompanyDialog open={shareOpen} onClose={() => setShareOpen(false)} company={company} feed={feed} origin={origin} />
    </div>
  )
}

function CompanyListings({ company, items, phone }: { company: PublicCompany; items: ListingWithProperty[]; phone: boolean }) {
  const isDesktop = useIsDesktop()
  const [op, setOp] = useState<Op>('todas')
  const [phoneMap, setPhoneMap] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const linkState = useMemo(() => fromCompanyState(company), [company])
  const venta = items.filter((i) => i.listing.operationType === 'venta').length
  const alquiler = items.filter((i) => i.listing.operationType === 'alquiler').length
  const shown = op === 'todas' ? items : items.filter((i) => i.listing.operationType === op)
  const bounds = useMemo(() => boundsOf(items), [items])

  if (items.length === 0) {
    return (
      <div className="rounded-card bg-white p-8 text-center shadow-card">
        <p className="font-serif text-[22px] text-ink">{company.name} aún no tiene propiedades publicadas.</p>
      </div>
    )
  }

  const chips = (
    <div className={phone ? 'flex gap-1.5' : 'flex flex-wrap gap-2'}>
      <button type="button" className={chip(op === 'todas')} aria-pressed={op === 'todas'} onClick={() => setOp('todas')}>Todas</button>
      {venta > 0 && <button type="button" className={chip(op === 'venta')} aria-pressed={op === 'venta'} onClick={() => setOp('venta')}>Venta · {venta}</button>}
      {alquiler > 0 && <button type="button" className={chip(op === 'alquiler')} aria-pressed={op === 'alquiler'} onClick={() => setOp('alquiler')}>Alquiler · {alquiler}</button>}
      {!isDesktop && (
        <button type="button" className={`${chip(phoneMap)} ${phone ? 'ml-auto' : ''}`} aria-pressed={phoneMap} onClick={() => setPhoneMap((v) => !v)}>
          <MapIcon aria-hidden="true" className="h-4 w-4" /> Mapa
        </button>
      )}
    </div>
  )

  const map = (
    <div className="relative h-full w-full overflow-hidden rounded-card bg-surface-muted shadow-card">
      <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-white px-3 py-1.5 font-sans text-sm font-medium text-ink shadow-card">
        Solo propiedades de {company.name}
      </span>
      <Suspense fallback={null}>
        <ExploreMap
          items={shown}
          selectedId={selectedId}
          hoveredId={hoveredId}
          onSelect={setSelectedId}
          onHover={setHoveredId}
          showPreviewCard
          isVenta={op !== 'alquiler'}
          emphasizedId={hoveredId}
          ownBounds={bounds}
          linkState={linkState}
          cardBottomReserve={36}
        />
      </Suspense>
    </div>
  )

  const list = (
    <div className={`grid grid-cols-1 gap-4 ${isDesktop ? 'lg:grid-cols-2' : phone ? '' : 'min-[560px]:grid-cols-2'}`}>
      {shown.map((item) => (
        <ExplorarListCard key={item.listing.id} item={item} highlighted={selectedId === item.listing.id} onHover={isDesktop ? setHoveredId : undefined} linkState={linkState} />
      ))}
    </div>
  )

  if (!isDesktop) {
    return (
      <div className="flex flex-col gap-4">
        {chips}
        {phoneMap ? <div className="h-[70vh]">{map}</div> : list}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">{list}</div>
      <div className="flex flex-col gap-3">
        <div className="flex justify-end">{chips}</div>
        <div className="sticky top-24 h-[calc(100vh-160px)] min-h-[420px]">{map}</div>
      </div>
    </div>
  )
}

function CompanyTeam({ team }: { team: AsesorProfile[] }) {
  return (
    <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5" aria-label="Su equipo">
      {team.map((p) => (
        <li key={p.uid} className="flex flex-col items-center rounded-card bg-white px-4 py-5 text-center shadow-card">
          <Avatar name={p.name} photoUrl={p.photoKey ? profilePhoto(p.photoKey) : undefined} size={72} />
          <p className="mt-3 font-sans text-base font-medium text-ink">{p.name}</p>
          <p className="font-sans text-sm text-ink-secondary">{propertiesWord(p.listingCount)}</p>
          <Link
            to={asesorPath(p.slug!)}
            className={`mt-4 inline-flex h-[42px] w-full items-center justify-center rounded-full bg-white font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft ${FOCUS_RING}`}
          >
            Ver perfil
          </Link>
        </li>
      ))}
    </ul>
  )
}

function CompanyAbout({ company, items, places }: { company: PublicCompany; items: ListingWithProperty[]; places: string[] }) {
  const ops = operationsWord(items.map((i) => i.listing.operationType))
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="rounded-card bg-white p-5 shadow-card md:p-6">
        <h2 className="font-serif text-[22px] font-normal text-ink">Sobre {company.name}</h2>
        {company.about && <p className="mt-2 whitespace-pre-line font-sans text-base text-ink">{company.about}</p>}
        <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {places.length > 0 && (
            <div><dt className={LABEL}>Distritos</dt><dd className="mt-1 font-sans text-base text-ink">{places.join(', ')}</dd></div>
          )}
          {ops && <div><dt className={LABEL}>Trabaja en</dt><dd className="mt-1 font-sans text-base text-ink">{ops}</dd></div>}
          {company.sinceYear && <div><dt className={LABEL}>En Oqupa desde</dt><dd className="mt-1 font-sans text-base text-ink">{company.sinceYear}</dd></div>}
        </dl>
      </section>
      <aside className="h-fit rounded-card bg-white p-5 shadow-card md:p-6">
        <p className={LABEL}>Empresa</p>
        {company.rucVerified ? (
          <p className="mt-2 flex items-start gap-2 font-sans text-base text-ink">
            <BadgeCheck aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-secondary" />
            RUC verificado con SUNAT por Oqupa.
          </p>
        ) : (
          <p className="mt-2 font-sans text-base text-ink-secondary">Oqupa aún no verificó el RUC de esta empresa.</p>
        )}
        <div className="mt-4 border-t border-border pt-2">
          <ReportPageButton pageKind="inmobiliaria" pageId={company.id} pageName={company.name} />
        </div>
      </aside>
    </div>
  )
}
