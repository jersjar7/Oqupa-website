import { lazy, Suspense, useMemo } from 'react'
import { Map as MapIcon, MessageCircle, ChartLine } from 'lucide-react'
import type { Block, OwnerListing, PeriodKey, Series } from '../types'
import { districtRows } from '../mapRows'
import { nationalRows } from '../pe08Rows'
import { outlinesUrlFor, usePlaceNames } from '../usePlaceNames'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { oneInLine, savedShort, topListings, weekTop } from '../mosaic'
import { trendSeries } from '../selectors'
import { fmt, moreDataText, shortDay } from '../words'
import { locatedLine } from './PlacesPanel'
import { placesMissingLine } from './MapTab'
import { Shape } from './AnalyticsSkeleton'
import { FOCUS_RING } from '@/app/components/ui/states'
import { ByProperty, CompactEmpty, CountWidget, MostViewed, OpensHero, ShownWidget, WIDGET } from './Mosaic'

const DistrictMap = lazy(() => import('./DistrictMap'))

/** The dashed card's line: without its "Necesitamos más datos" (the card says it), in General's word, aperturas. */
export const opensWords = (text: string) => text
  .replace(/^Necesitamos más datos[.:]?\s*/, '')
  .replace(/\bvistas\b/g, 'aperturas').replace(/\bvista\b/g, 'apertura')
  .replace(/^./, (c) => c.toUpperCase())

const EMPTY_PLACES = 'Aún no hay datos de lugar. Un distrito aparece cuando 3 personas o más las abren desde ahí.'

/** Desde dónde las abrieron — the small district map, how many opens have a place, and the way to the Mapa tab. */
function PlacesCard({ block, onSeeMap, className = '' }: { block: Block; onSeeMap: () => void; className?: string }) {
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const { names, index } = usePlaceNames(peruWide)
  const opens = block.totals.seen
  const d = useMemo(() => {
    const three = peruWide ? nationalRows(block.places, names, opens) : null
    return three && three.kind === 'rows' ? three : districtRows(block.places)
  }, [block.places, peruWide, names, opens])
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
  const periodSeen = (l: OwnerListing) => Number(l.totals?.[period]?.seen) || 0
  return (
    <div className="grid grid-cols-2 gap-5 sm:grid-cols-1 lg:grid-cols-3" data-testid="analytics-general">
      <OpensHero block={block} points={points} period={period} countingSince={countingSince} className="order-1 col-span-2 sm:col-span-1 lg:col-span-2" />

      {top && weekBlock
        ? (
          <MostViewed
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
      <PlacesCard block={block} onSeeMap={onSeeMap} className={`order-8 col-span-2 sm:col-span-1 ${byProperty ? 'lg:col-start-3 lg:row-start-4' : 'lg:col-start-2 lg:row-start-3'}`} />
    </div>
  )
}
