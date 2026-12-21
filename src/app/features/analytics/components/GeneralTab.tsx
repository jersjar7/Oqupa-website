import { lazy, Suspense, useMemo } from 'react'
import { Clock, Map as MapIcon, MessageCircle, ChartLine, Signpost } from 'lucide-react'
import type { Block, Heat, OwnerListing, PeriodKey, Series } from '../types'
import { districtRows } from '../mapRows'
import { nationalRows } from '../pe08Rows'
import { outlinesUrlFor, usePlaceNames } from '../usePlaceNames'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { oneInLine, openedThisWeek, savedShort, topListings, weekTop } from '../mosaic'
import { arrivalRows } from '../numbers'
import { trendSeries } from '../selectors'
import { fmt, moreDataText, shortDay } from '../words'
import { locatedLine } from './PlacesPanel'
import { placesMissingLine } from './MapTab'
import { Shape } from './AnalyticsSkeleton'
import { FOCUS_RING } from '@/app/components/ui/states'
import { ArrivalsWidget, FunnelWidget, HeatWidget } from './GeneralWidgets'
import { ByProperty, CompactEmpty, CountWidget, MostViewed, OpensHero, ShownWidget, WIDGET } from './Mosaic'

const DistrictMap = lazy(() => import('./DistrictMap'))

/** The dashed card's line: without its "Necesitamos más datos" (the card says it), in General's word, aperturas. */
export const opensWords = (text: string) => text
  .replace(/^Necesitamos más datos[.:]?\s*/, '')
  .replace(/\bvistas\b/g, 'aperturas').replace(/\bvista\b/g, 'apertura')
  .replace(/^./, (c) => c.toUpperCase())

/** «Aparece cuando las hayan abierto 20 veces; van 7.» — what is missing, in one sentence. */
const appearsLine = (what: string, thin: { status: string; n?: number; min?: number } | undefined, fallback: string) =>
  thin && thin.status === 'too-few' && typeof thin.min === 'number'
    ? `Aparece cuando ${what} ${fmt(thin.min)} veces; van ${fmt(thin.n ?? 0)}.`
    : fallback

const EMPTY_PLACES = 'Aún no hay datos de lugar. Un distrito aparece cuando 3 personas o más las abren desde ahí.'

/** The places data of a block: the rows, whether there is a map to draw, and the district names. */
function usePlaces(block: Block) {
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const { names, index } = usePlaceNames(peruWide)
  const opens = block.totals.seen
  const d = useMemo(() => {
    const three = peruWide ? nationalRows(block.places, names, opens) : null
    return three && three.kind === 'rows' ? three : districtRows(block.places)
  }, [block.places, peruWide, names, opens])
  return { peruWide, names, index, d, empty: d.kind === 'none' || !d.named }
}

/** Desde dónde las abrieron — the small district map, how many opens have a place, and the way to the Mapa tab. */
function PlacesCard({ block, places, onSeeMap, className = '' }: { block: Block; places: ReturnType<typeof usePlaces>; onSeeMap: () => void; className?: string }) {
  const { peruWide, names, index, d } = places
  const frame = d.kind === 'rows' && d.national ? d.national.frame : 'PE20'
  const frameName = names.department(frame) ?? 'Piura'
  const outlines = peruWide ? outlinesUrlFor(frame, index) : undefined
  if (d.kind === 'none' || !d.named) {
    return (
      <CompactEmpty
        title="Desde dónde las abrieron"
        icon={<MapIcon className="size-5" strokeWidth={1.8} />}
        line={d.kind === 'none' ? placesMissingLine(block) : EMPTY_PLACES}
        testId="analytics-places-card"
        className={className}
      />
    )
  }
  return (
    <section className={`${WIDGET} flex flex-col ${className}`} data-testid="analytics-places-card">
      <h2 className="font-sans text-[13px] font-medium uppercase leading-snug tracking-[1px] text-ink-secondary">Desde dónde las abrieron</h2>
      {peruWide && !outlines
        ? <Shape className="mt-3 h-[170px] w-full flex-1 rounded-[16px]" />
        : (
          <Suspense fallback={<Shape className="mt-3 h-[170px] w-full flex-1 rounded-[16px]" />}>
            <DistrictMap
              still
              level="district"
              shaded={d.shaded}
              outlinesUrl={outlines ?? undefined}
              frame={frame}
              className="mt-3 min-h-[170px] w-full flex-1"
              label={`Mapa de ${frameName}: ${d.rows.map((r) => `${r.label} ${fmt(r.value)}`).join(', ')}`}
            />
          </Suspense>
        )}
      {d.national && (
        <p className="mt-3 text-sm text-ink" data-testid="analytics-places-three">
          Departamento de {frameName}: {fmt(d.rows.reduce((t, r) => t + r.value, 0) + d.other)}
          {' · '}resto del Perú: {fmt(d.national.departments.reduce((t, r) => t + r.value, 0) + d.national.otherDepartments)}
          {' · '}fuera del Perú: {fmt(d.national.abroad)}
        </p>
      )}
      <p className="mt-3 text-sm text-ink">{locatedLine(d)}</p>
      <button
        type="button"
        onClick={onSeeMap}
        className={`mt-2 inline-flex min-h-11 items-center rounded-full font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}
      >
        Ver mapa →
      </button>
    </section>
  )
}

/**
 * WEB-AN (ADR-102, boards w-s-an and m-w-s-an) — Analítica → General as a mosaic:
 * the main number inside its chart, widgets of different sizes, one plain
 * sentence and at most one action each. Real numbers however small (0 stays 0,
 * ADR-053); a part with too little shows one compact line, never a made-up
 * number. Three columns on a computer, one column on a tablet, and on a phone
 * the first screen is the main number and its chart.
 */
export default function GeneralTab({ block, series, period, countingSince, onSeeMap, onSeeProperties, listings, weekBlock }: {
  block: Block
  series: Series | undefined
  period: PeriodKey
  countingSince: string | null | undefined
  whatsappSince?: string | null | undefined
  onSeeMap: () => void
  onSeeProperties: () => void
  listings: OwnerListing[]
  /** The last 7 counted days, for «Tu propiedad más vista esta semana». */
  weekBlock: Pick<Block, 'from' | 'to'> | undefined
}) {
  const t = block.totals
  const points = useMemo(() => trendSeries(series, block), [series, block])
  const top = weekTop(listings)
  const ranked = topListings(listings, period, 5)
  // With fewer than two opened properties there is nothing to rank: the list is left out and the right-hand widgets move left.
  const byProperty = ranked.length >= 2
  const places = usePlaces(block)
  const heat = block.heat
  const heatOk = heat?.status === 'ok' && Array.isArray(heat.cells) && heat.cells.length === 84
  const arrivals = arrivalRows(block.sources, t.seen)
  const arrivalsOk = arrivals.kind !== 'thin'
  // Heat and arrivals both too thin and no places either: the three short lines stack beside the funnel (w-s-an-one-2).
  const stackPlaces = !heatOk && !arrivalsOk && places.empty
  const periodSeen = (l: OwnerListing) => Number(l.totals?.[period]?.seen) || 0
  return (
    <div className="space-y-5" data-testid="analytics-general">
    <div className="grid grid-cols-2 gap-5 sm:grid-cols-1 lg:grid-cols-3" data-testid="analytics-mosaic">
      <OpensHero block={block} points={points} period={period} countingSince={countingSince} className="order-1 col-span-2 sm:col-span-1 lg:col-span-2" />

      {top && weekBlock
        ? (
          <MostViewed
            openedCount={openedThisWeek(listings)}
            listing={top}
            name={top.name}
            count={listings.length}
            week={weekBlock}
            className="order-6 col-span-2 sm:order-2 sm:col-span-1 lg:order-none lg:col-start-3 lg:row-span-2 lg:row-start-1"
          />
        )
        : (
          <CompactEmpty
            title="Tu propiedad más vista esta semana"
            icon={<ChartLine className="size-5" strokeWidth={1.8} />}
            line="Aún ninguna de tus propiedades se abrió esta semana."
            testId="analytics-most-viewed"
            className="order-6 col-span-2 sm:order-2 sm:col-span-1 lg:order-none lg:col-start-3 lg:row-start-1"
          />
        )}

      {t.whatsapp === null
        ? (
          <CompactEmpty
            title="Tocaron WhatsApp"
            icon={<MessageCircle className="size-5" strokeWidth={1.8} />}
            line={opensWords(moreDataText('whatsapp', { status: 'not-recorded' }))}
            testId="analytics-whatsapp"
            className="order-2 col-span-2 sm:order-3 sm:col-span-1 lg:col-span-1 lg:col-start-1 lg:row-start-2"
          />
        )
        : (
          <CountWidget
            testId="analytics-whatsapp"
            label="Tocaron WhatsApp"
            value={t.whatsapp}
            line={oneInLine(t.seen, t.whatsapp, 'whatsapp')}
            compactOnPhone
            note={block.whatsappFrom ? `Contamos desde el ${shortDay(block.whatsappFrom)}.` : undefined}
            action={listings.length > 1 ? { label: 'Ver por propiedad', onClick: onSeeProperties } : undefined}
            className="order-2 col-span-2 sm:order-3 sm:col-span-1 lg:col-start-1 lg:row-start-2"
          />
        )}
      <CountWidget
        testId="analytics-saved"
        label="Las guardaron"
        value={t.saved}
        line={oneInLine(t.seen, t.saved, 'saved')}
        shortLine={savedShort(t.seen, t.saved) ?? undefined}
        className="order-3 col-span-1 sm:order-4 lg:col-start-2 lg:row-start-2"
      />
      <ShownWidget block={block} points={points} className={`order-4 col-span-1 sm:order-5 ${byProperty ? 'lg:col-start-3 lg:row-start-3' : 'lg:col-start-1 lg:row-start-3'}`} />

      {byProperty
        ? (
          <ByProperty
            rows={ranked}
            total={periodSeen}
            listingsCount={listings.length}
            opens={t.seen}
            phoneCount={4}
            onSeeAll={onSeeProperties}
            className="order-7 col-span-2 sm:col-span-1 lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-3"
          />
        )
        : null}
      {!stackPlaces && <PlacesCard block={block} places={places} onSeeMap={onSeeMap} className={`order-8 col-span-2 sm:col-span-1 ${byProperty ? 'lg:col-start-3 lg:row-start-4' : 'lg:col-start-2 lg:row-start-3'}`} />}
    </div>

    {/* WEB-AN2 (w-s-an-3, m-w-s-an-4/5): the steps, the hours and the arrivals, below the mosaic. */}
    <div className="grid gap-5 lg:grid-cols-12" data-testid="analytics-lower">
      <FunnelWidget block={block} period={period} className="lg:col-span-7" />
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
        {heatOk
          ? <HeatWidget heat={heat as Extract<Heat, { status: 'ok' }>} className="flex-1" />
          : (
            <CompactEmpty
              title="A qué hora las abren"
              icon={<Clock className="size-5" strokeWidth={1.8} />}
              line={appearsLine('las hayan abierto', heat && heat.status !== 'ok' ? heat : { status: 'too-few', n: heat?.n ?? 0, min: 20 }, opensWords(moreDataText('heat', heat && heat.status !== 'ok' ? heat : { status: 'too-few', n: 0, min: 20 })))}
              testId="analytics-heat"
            />
          )}
        {!heatOk && !arrivalsOk && (
          <CompactEmpty
            title="Cómo llegaron"
            icon={<Signpost className="size-5" strokeWidth={1.8} />}
            line={appearsLine('sepamos cómo llegaron', block.sources, opensWords(arrivals.kind === 'thin' ? arrivals.text : ''))}
            testId="analytics-sources"
          />
        )}
        {stackPlaces && <PlacesCard block={block} places={places} onSeeMap={onSeeMap} />}
      </div>
      {arrivalsOk && <ArrivalsWidget arrivals={arrivals} period={period} className="lg:col-span-12" />}
      {!arrivalsOk && heatOk && (
        <CompactEmpty
          title="Cómo llegaron"
          icon={<Signpost className="size-5" strokeWidth={1.8} />}
          line={appearsLine('sepamos cómo llegaron', block.sources, opensWords(arrivals.kind === 'thin' ? arrivals.text : ''))}
          testId="analytics-sources"
          className="lg:col-span-12"
        />
      )}
    </div>
    </div>
  )
}
