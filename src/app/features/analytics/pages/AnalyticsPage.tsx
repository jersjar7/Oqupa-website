import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { PhoneProActions, usePhonePro } from '@/app/components/shell/phonePro'
import { PeriodSelect } from '../components/PhoneAnalitica'
import Spinner from '@/app/components/ui/Spinner'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import BackLink from '@/app/components/ui/BackLink'
import { useListingAnalytics, useOwnerAnalytics } from '../useOwnerAnalytics'
import { focusListingId, normalizeBlock } from '../selectors'
import type { OwnerAnalytics, PeriodKey } from '../types'
import { joinLine, moreDataText, pronoun, shortDay } from '../words'
import { ArrowLeft, Clock, Map as MapIcon } from 'lucide-react'
import Funnel from '../components/Funnel'
import HeatMap from '../components/HeatMap'
import PlacesMap from '../components/PlacesMap'
import PlacesNational from '../components/PlacesNational'
import DashedCard from '../components/DashedCard'
import { opensWords } from '../components/GeneralTab'
import PropertyList from '../components/PropertyList'
import CompareTab from '../components/CompareTab'
import MarketTab from '../components/MarketTab'
import { ListingViews, PriceAndSearches, SimilarHomes, type ListingView } from '../components/ListingTools'
import WhatItHas from '../components/WhatItHas'
import SearchDemand from '../components/SearchDemand'
import { HasCard, SimilarSearchesCard } from '../components/SearchesAndHas'
import { SEARCH_DEMAND_SWITCH } from '../searchDemand'
import { FOCUS_RING } from '@/app/components/ui/states'
import GeneralTab from '../components/GeneralTab'
import MapTab, { type MapMode } from '../components/MapTab'
import AnalyticsTabs, { type AnalyticsTab } from '../components/AnalyticsTabs'
import AnalyticsSkeleton from '../components/AnalyticsSkeleton'
import Section, { MoreData } from '../components/Section'
import { HowTheyArrived, NumbersHeader, OpensByDay, TotalsCards } from '../components/ListingNumbers'
import { liveFrom, periodOptions } from '../numbers'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { OWNER_REPORTS_PATH, OWNER_REPORTS_SWITCH } from '@/app/features/ownerReport/sender'
import { useChartPalette } from '../palette'

const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: '7', label: '7 días' },
  { key: '30', label: '30 días' },
  { key: '90', label: '90 días' },
]

const NOT_READY = 'Todavía estamos preparando los números de esta propiedad. Vuelve en unos minutos.'
const NOT_FOUND = 'No encontramos los números de esta propiedad.'
const NOT_READY_ALL = 'Todavía estamos preparando tus números. Vuelve en unos minutos.'

/** "11 nov a las 4:05 a. m." in Lima time, from the page's build time. */
function builtText(builtAt: OwnerAnalytics['builtAt']): string | null {
  const d = !builtAt ? null : builtAt instanceof Date ? builtAt : typeof builtAt.toDate === 'function' ? builtAt.toDate() : null
  if (!d) return null
  const day = shortDay(d.toLocaleDateString('en-CA', { timeZone: 'America/Lima' }))
  const time = d.toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: 'numeric', minute: '2-digit', hour12: true })
    .replace(/\s?a\.?\s?m\.?/i, ' a. m.').replace(/\s?p\.?\s?m\.?/i, ' p. m.')
  return `${day} a las ${time}`
}

/**
 * Names people can tell apart: an agent with three "Departamento en Castilla"
 * gets their facts line, and a number if even that repeats (break-it web 2 #2).
 */
function uniqueNames(listings: OwnerAnalytics['listings']): Record<string, string> {
  const count = (xs: string[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())
  const byName = count(listings.map((l) => l.name))
  const withSub = listings.map((l) => ((byName.get(l.name) ?? 0) > 1 && l.sub ? `${l.name} · ${l.sub}` : l.name))
  const bySub = count(withSub)
  const seen = new Map<string, number>()
  return Object.fromEntries(listings.map((l, k) => {
    const base = withSub[k] ?? l.name
    if ((bySub.get(base) ?? 0) < 2) return [l.id, base]
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    // The number first, so a cut-off label still shows which one it is (break-it web 3 #2).
    return [l.id, `${n}. ${base}`]
  }))
}

const NOTE_WORDS: Record<string, string> = { 'price-down': 'Bajaste el precio', 'price-up': 'Subiste el precio', photos: 'Fotos nuevas' }

/** NEG-07 (board w-an-listing): what changed on this home during the period, under its line. */
function ChangeNotes({ block }: { block: { from: string; to: string; marks?: { list?: Array<{ day: string; kind: string }> } } }) {
  const palette = useChartPalette()
  const seen = new Set<string>()
  const list = (block.marks?.list ?? []).filter((m) => {
    const k = `${m.day}|${m.kind}`
    if (m.day < block.from || m.day > block.to || seen.has(k)) return false
    seen.add(k)
    return true
  })
  if (!list.length) return null
  return (
    <ul className="mt-3 space-y-1 text-[15px] text-ink" aria-label="Cambios en estos días" data-testid="listing-change-notes">
      {list.map((m) => (
        <li key={`${m.day}-${m.kind}`} className="flex gap-2">
          <span aria-hidden="true" className={`mt-2 h-2 w-2 shrink-0 rounded-full ${palette.noteDot}`} />
          <span><span className="text-ink-secondary">{shortDay(m.day)}:</span> {NOTE_WORDS[m.kind] ?? ''}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Analítica for owners (ADR-058). Every section of the design is here; a
 * section the server could not fill says "Necesitamos más datos…".
 */

export default function AnalyticsPage() {
  // PUB-10: /app/listings/:id/numeros opens this page on one listing (Mis propiedades → Ver números).
  const { id: routeId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const state = useOwnerAnalytics(user?.id)
  // NEG-05: "Informe para el dueño" is reached from here, behind its server switch (off on production).
  const ownerReportsOn = useCapabilitySwitch(OWNER_REPORTS_SWITCH)
  // NEG-38: «Qué buscan» reads PUB-38's map searches, behind the same server switch (off).
  const demandOn = useCapabilitySwitch(SEARCH_DEMAND_SWITCH)
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const [period, setPeriod] = useState<PeriodKey>('30')
  const [scope, setScope] = useState<string>('all')
  const [tab, setTab] = useState<AnalyticsTab>('general')
  const [mapMode, setMapMode] = useState<MapMode>('distritos')
  // NEG-07: one home's views (Resumen, Frente a parecidas, Precio y búsquedas).
  const [listingView, setListingView] = useState<ListingView>('resumen')
  // On paper the chart is drawn at a fixed width, so it is never cut at the edge (break-it web 3 #6).
  const [, setPrinting] = useState(false)
  useEffect(() => {
    const before = () => setPrinting(true)
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])

  const data = state.status === 'ready' ? state.data : null
  // A listing in the address that is not one of this owner's shows nobody's numbers.
  const routeUnknown = !!routeId && !!data && !data.listings.some((l) => l.id === routeId)
  // An owner with one listing is spoken to about that listing (break-it web 3 #1).
  const effectiveScope = routeId ?? (data && data.listings.length === 1 && data.listings[0] ? data.listings[0].id : scope)
  const focusId = data && !routeUnknown ? focusListingId(data, effectiveScope) : null
  const focus = useListingAnalytics(focusId)

  const many = !data || effectiveScope === 'all' || !data.listings.some((l) => l.id === effectiveScope)
  const focusListing = data?.listings.find((l) => l.id === focusId)

  const listingNames = useMemo(() => uniqueNames(data?.listings ?? []), [data])

  // One listing: the 90 days read "Todo" while they hold everything counted for it.
  const longest = data && focusListing ? (normalizeBlock(focus.data?.periods?.['90']) ?? normalizeBlock(data.periods?.['90'])) : undefined
  const longestIsAll = !!longest && !!data && !!focusListing && (
    longest.from === data.countingSince?.counts
  )
  const periodWords = !many && period === '90' && longestIsAll ? 'todo lo contado' : `últimos ${period} días`

  const pro = usePhonePro()
  useSetPageMeta(routeId ? { title: 'Mis propiedades' } : {
    title: 'Analítica',
    // PE-08: Mercado is the market of a departamento, not the owner's own homes.
    subtitle: data && peruWide && tab === 'mercado' ? 'Mercado de todo Oqupa' : data
      ? `${many ? (data.listings.length === 1 ? 'Tu propiedad' : `Tus ${data.listings.length} propiedades`) : (focusId ? listingNames[focusId] : '') ?? ''} · ${periodWords}`
      : undefined,
  })


  // NEG-06: while it loads, the page's shape in grey — never a number, never a spinner in the middle.
  if (state.status === 'loading') return <AnalyticsSkeleton />
  if (state.status === 'error') {
    return (
      <>
      {routeId && <div className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8"><BackLink to="/app/listings">Mis propiedades</BackLink></div>}
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="font-serif text-[22px] text-text-primary">No pudimos abrir tu analítica.</p>
        <p className="mt-2 text-text-secondary">Vuelve a intentarlo en unos minutos.</p>
      </div>
      </>
    )
  }
  if (routeUnknown || (routeId && state.status === 'none')) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <BackLink to="/app/listings">Mis propiedades</BackLink>
        <Section title={NOT_FOUND}><MoreData text="Si la publicaste hoy, sus números aparecen mañana." /></Section>
      </div>
    )
  }
  if (state.status === 'none' || !data || data.listings.length === 0) {
    return (
      <>
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="font-serif text-[22px] text-text-primary">Cuando publiques una propiedad, aquí verás cómo le va.</p>
        <Link
          to="/app/listings/new"
          className="mt-6 inline-flex h-12 items-center rounded-full bg-primary px-6 font-sans text-base font-bold uppercase tracking-[1px] text-white hover:bg-primary-hover"
        >
          Publicar
        </Link>
      </div>
      </>
    )
  }

  const pageBlock = data.periods?.[period]
  const listingBlock = normalizeBlock(focus.data?.periods?.[period])
  const block = many ? normalizeBlock(pageBlock) : listingBlock
  const series = many ? data.series : focus.data?.series
  const listingWaiting = !many && focus.loading
  const listingMissing = !many && !focus.loading && !listingBlock
  const built = builtText(data.builtAt)

  const onPick = (value: string) => {
    setListingView('resumen')
    if (!routeId) { setScope(value); return }
    navigate(value === 'all' ? '/app/analitica' : `/app/listings/${value}/numeros`)
  }

  const periodLine = (
    <p className="text-sm text-text-secondary" aria-live="polite">
      {joinLine([
        block ? `Del ${shortDay(block.from)} al ${shortDay(block.to)}` : '',
        block && block.from === data.countingSince?.counts ? `contamos desde el ${shortDay(block.from)}` : '',
        built ? `actualizado el ${built}` : '',
        state.refreshing ? 'actualizando…' : '',
      ])}
    </p>
  )
  const picker = data.listings.length > 1 && (
    <>
      <label className="sr-only" htmlFor="analytics-scope">Propiedad</label>
      <select
        id="analytics-scope"
        value={many ? 'all' : (focusId ?? 'all')}
        onChange={(e) => onPick(e.target.value)}
        className="h-11 w-full max-w-full truncate rounded-full sm:w-auto sm:max-w-[26rem] border border-border bg-white px-4 text-sm text-text-primary"
      >
        <option value="all">Todas tus propiedades</option>
        {data.listings.map((l) => <option key={l.id} value={l.id}>{listingNames[l.id] ?? l.name}</option>)}
      </select>
    </>
  )
  const printButton = (
    <button
      type="button"
      onClick={() => window.print()}
      className="h-11 rounded-full border-[1.5px] border-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:border-secondary-hover hover:text-secondary-hover"
    >
      Descargar reporte
    </button>
  )
  // NEG-05: the owner report starts on the listing on screen.
  const ownerReportLink = ownerReportsOn && (
    <Link
      to={!many && focusId ? `${OWNER_REPORTS_PATH}?propiedad=${encodeURIComponent(focusId)}` : OWNER_REPORTS_PATH}
      className="inline-flex h-11 items-center rounded-full border-[1.5px] border-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:border-secondary-hover hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
    >
      Informe para el dueño
    </Link>
  )
  const printHeading = (
    <div className="hidden print:block">
      <p className="font-serif text-[28px]">Analítica — {many ? 'todas tus propiedades' : (focusId ? listingNames[focusId] : '')}</p>
      <p className="text-sm">
        Datos de Oqupa · {block ? `del ${shortDay(!many && series ? liveFrom(series, block, focusListing?.publishedDay) : block.from)} al ${shortDay(block.to)}` : ''}
        {' · '}reporte del {shortDay(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }))}
      </p>
    </div>
  )
  const teamNote = (
    <p className="pb-4 text-center font-serif text-xs font-light italic text-text-tertiary">
      Las visitas del equipo de Oqupa no cuentan en estos números.
    </p>
  )

  // PUB-10 — one listing, in the concept's look (board w-numbers).
  if (!many && focusListing) {
    // Days before the listing existed are not days nobody opened it (review 2 #5).
    const shownFrom = block ? liveFrom(series, block, focusListing.publishedDay) : undefined
    // Published after the last counted day (periods end yesterday): its 0s would mean "unknown" (review 3 #2).
    const notYet = !!block && !!focusListing.publishedDay && focusListing.publishedDay > block.to
    // «Qué buscan» while its switch is off (or just turned off) is the Resumen.
    const view: ListingView = listingView === 'buscan' && !demandOn ? 'resumen' : listingView
    return (
      <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:px-0">
        {routeId && <div className="print:hidden"><BackLink to="/app/listings">Mis propiedades</BackLink></div>}
        {/* NEG-07: opened from Analítica → Propiedad, the way back to the list of homes. */}
        {!routeId && data.listings.length > 1 && (
          <button
            type="button"
            onClick={() => { setScope('all'); setTab('propiedad'); setListingView('resumen') }}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover print:hidden ${FOCUS_RING}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Propiedad
          </button>
        )}
        <NumbersHeader
          listing={focusListing}
          today={data.today}
          aside={(
            <div className="flex flex-col gap-2 print:hidden lg:items-end">
              {/* On Analítica the picker stays where it was used; from Mis propiedades it waits below (review 2 #6). */}
              {!routeId && picker && <div className="flex flex-wrap items-center gap-2">{picker}</div>}
              <SegmentedControl
                label="Periodo"
                options={periodOptions(longestIsAll)}
                value={period}
                onChange={setPeriod}
                className="w-full lg:w-[300px]"
              />
            </div>
          )}
        />
        <p className="text-sm text-text-secondary" aria-live="polite">
          {joinLine([
            block && shownFrom && !notYet ? `Del ${shortDay(shownFrom)} al ${shortDay(block.to)}` : '',
            notYet ? '' : block && shownFrom === focusListing.publishedDay ? `${pronoun(focusListing.propertyType)} publicaste el ${shortDay(shownFrom)}` : block && block.from === data.countingSince?.counts ? `contamos desde el ${shortDay(block.from)}` : '',
            built ? `actualizado el ${built}` : '',
            state.refreshing ? 'actualizando…' : '',
          ])}
        </p>
        {printHeading}

        {listingWaiting ? (
          <div className="flex min-h-[30vh] items-center justify-center"><Spinner /></div>
        ) : listingMissing || !block ? (
          <Section title={listingNames[focusListing.id] ?? 'Analítica'}><MoreData text={NOT_READY} /></Section>
        ) : notYet ? (
          <Section title={listingNames[focusListing.id] ?? 'Analítica'}><MoreData text={`Si ${pronoun(focusListing.propertyType)} publicaste hoy, sus números aparecen mañana.`} /></Section>
        ) : (
          <>
            <ListingViews value={view} onChange={setListingView} withDemand={demandOn} />
            {view === 'parecidas' ? (
              <div role="tabpanel" aria-labelledby="listing-view-parecidas"><SimilarHomes block={block} listing={focusListing} /></div>
            ) : view === 'precio' ? (
              <div role="tabpanel" aria-labelledby="listing-view-precio"><PriceAndSearches block={block} listing={focusListing} series={series} /></div>
            ) : view === 'buscan' ? (
              <div role="tabpanel" aria-labelledby="listing-view-buscan">
                <SearchDemand
                  block={block}
                  listing={focusListing}
                  searchSeries={focus.data?.searchSeries}
                  marks={normalizeBlock(focus.data?.periods?.['90'])?.marks?.list}
                  thirty={period === '90' ? normalizeBlock(focus.data?.periods?.['30'])?.mapSearches : undefined}
                />
              </div>
            ) : view === 'tiene' ? (
              <div role="tabpanel" aria-labelledby="listing-view-tiene"><WhatItHas features={block.features} listing={focusListing} from={block.from} to={block.to} /></div>
            ) : (
            <div role="tabpanel" aria-labelledby="listing-view-resumen" className="space-y-5">
            <TotalsCards
              block={block}
              period={period}
              propertyType={focusListing.propertyType}
              countingSince={data.countingSince?.counts}
              whatsappSince={data.countingSince?.whatsapp}
              publishedDay={focusListing.publishedDay}
              isAll={period === '90' && longestIsAll}
            />
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start print:block print:space-y-5">
              <OpensByDay series={series} block={block} propertyType={focusListing.propertyType} publishedDay={focusListing.publishedDay}>
                <ChangeNotes block={block} />
              </OpensByDay>
              <HowTheyArrived sources={block.sources} opens={block.totals.seen} propertyType={focusListing.propertyType} />
            </div>

            {/* PUB-40 (w-numbers): homes like it in map searches, and what the most-opened similar homes have. */}
            {demandOn && (
              <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start print:block print:space-y-5">
                <SimilarSearchesCard block={block} listing={focusListing} period={period} />
                <HasCard block={block} listing={focusListing} />
              </div>
            )}

            {/* NEG-07 (board w-an-new): a part with too little is the dashed card, never a made-up number. */}
            <div className="grid gap-5 lg:grid-cols-3">
              <div className="min-w-0 lg:col-span-2">
                {block.heat?.status === 'ok'
                  ? <HeatMap heat={block.heat} title={`Cuándo ${pronoun(focusListing.propertyType)} miran`} />
                  : <DashedCard title={`A qué hora ${pronoun(focusListing.propertyType)} abren`} icon={<Clock className="h-6 w-6" strokeWidth={1.8} />} line={block.heat ? opensWords(moreDataText('heat', block.heat)) : undefined} testId="analytics-heat" className="h-full justify-center" />}
              </div>
              <Funnel totals={block.totals} many={false} propertyType={focusListing.propertyType} whatsappFrom={block.whatsappFrom} />
            </div>

            {block.places?.status === 'ok'
              ? (peruWide && block.places.national
                ? <PlacesNational places={block.places} listingDistricts={[focusListing.district]} />
                : <PlacesMap places={block.places} listingDistricts={[focusListing.district]} />)
              : <DashedCard title={`Desde dónde ${pronoun(focusListing.propertyType)} abrieron`} icon={<MapIcon className="h-6 w-6" strokeWidth={1.8} />} line={opensWords(moreDataText('places', block.places ?? { status: 'not-recorded' }))} testId="analytics-places" />}
            </div>
            )}
          </>
        )}
        {/* The other listings and the printed report: below the numbers, as the concept keeps the top for them. */}
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {routeId && picker}
          {ownerReportLink}
          {printButton}
        </div>
        {!listingWaiting && !listingMissing && block && teamNote}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:px-0">
      {/* NEG-06: the tabs, the period and the actions. */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <AnalyticsTabs value={tab} onChange={setTab} phone={pro} />
        {/* Mercado is all of Oqupa over its own windows: no listing, no period (NEG-07). */}
        {tab !== 'mercado' && <div className="flex flex-wrap items-center gap-2">
          {/* WEB-AN (m-w-s-an): on the phone General's first screen is the main number and its chart: the picker waits (Propiedad opens one home). */}
          {!(pro && tab === 'general') && picker}
          {pro ? <PhoneProActions><PeriodSelect value={period} onChange={setPeriod} /></PhoneProActions> : <div role="group" aria-label="Periodo" className="inline-flex rounded-full border border-border bg-white p-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={period === p.key}
                onClick={() => setPeriod(p.key)}
                className={`h-9 rounded-full px-4 text-sm font-medium ${period === p.key ? 'bg-secondary text-white' : 'text-text-secondary hover:text-text-primary'}`}
              >
                {p.label}
              </button>
            ))}
          </div>}
        </div>}
      </div>
      {tab !== 'mercado' && !(pro && tab === 'general') && periodLine}

      {printHeading}

      <div id="analytics-tabpanel" role="tabpanel" aria-labelledby={`analytics-tab-${tab}`} className="space-y-5">
        {!block ? (
          <Section title="Analítica"><MoreData text={NOT_READY_ALL} /></Section>
        ) : tab === 'general' ? (
          <GeneralTab
            block={block}
            series={series}
            period={period}
            countingSince={data.countingSince?.counts}
            whatsappSince={data.countingSince?.whatsapp}
            onSeeMap={() => { setMapMode('distritos'); setTab('mapa') }}
            onSeeProperties={() => setTab('propiedad')}
            listings={data.listings}
            weekBlock={normalizeBlock(data.periods?.['7'])}
          />
        ) : tab === 'mapa' ? (
          <MapTab block={block} listings={data.listings} mode={mapMode} onMode={setMapMode} />
        ) : tab === 'propiedad' ? (
          <PropertyList data={data} period={period} block={block} names={listingNames} onOpen={(id) => { setListingView('resumen'); setScope(id) }} />
        ) : tab === 'comparar' ? (
          <CompareTab data={data} period={period} block={block} names={listingNames} />
        ) : (
          <MarketTab market={data.market} frame={block.places && block.places.status !== 'not-recorded' ? block.places.national?.frame : undefined} />
        )}
      </div>

      {!pro && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {ownerReportLink}
          {printButton}
        </div>
      )}
      {block && teamNote}
    </div>
  )
}
