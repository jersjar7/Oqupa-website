import { lazy, Suspense, useMemo } from 'react'
import { Clock, Map as MapIcon, Signpost } from 'lucide-react'
import type { Block, PeriodKey, Series } from '../types'
import { districtRows } from '../mapRows'
import { nationalRows } from '../pe08Rows'
import { outlinesUrlFor, usePlaceNames } from '../usePlaceNames'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { arrivalRows } from '../numbers'
import { fmt, moreDataText } from '../words'
import DashedCard from './DashedCard'
import { HowTheyArrived, TotalsCards } from './ListingNumbers'
import OpensTrend from './OpensTrend'
import Funnel from './Funnel'
import HeatMap from './HeatMap'
import { locatedLine } from './PlacesPanel'
import { placesMissingLine } from './MapTab'
import { Shape } from './AnalyticsSkeleton'
import { FOCUS_RING } from '@/app/components/ui/states'
import { usePhonePro } from '@/app/components/shell/phonePro'
import { OnComputerNote } from './PhoneAnalitica'

const DistrictMap = lazy(() => import('./DistrictMap'))

/** The dashed card's line: without its "Necesitamos más datos" (the card says it), in General's word, aperturas. */
export const opensWords = (text: string) => text
  .replace(/^Necesitamos más datos[.:]?\s*/, '')
  .replace(/\bvistas\b/g, 'aperturas').replace(/\bvista\b/g, 'apertura')
  .replace(/^./, (c) => c.toUpperCase())

/** Desde dónde las abrieron — the small district map, how many opens have a place, and the way to the Mapa tab. */
function PlacesCard({ block, onSeeMap }: { block: Block; onSeeMap: () => void }) {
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
      <DashedCard
        title="Desde dónde las abrieron"
        icon={<MapIcon className="h-6 w-6" strokeWidth={1.8} />}
        line={d.kind === 'none' ? placesMissingLine(block) : 'Se muestra cuando al menos 3 personas abren desde un distrito.'}
        testId="analytics-places-card"
      />
    )
  }
  return (
    <section className="flex min-w-0 flex-col rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-6" data-testid="analytics-places-card">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Desde dónde las abrieron</h2>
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
 * NEG-06 (board w-an-general, and w-an-empty for a new account) — Analítica →
 * General: the four totals, opens per day against the days before, the steps
 * from shown to WhatsApp, where they opened from, at what time, and how they
 * arrived. Real numbers however small (0 stays 0, ADR-053); a part with too
 * little shows the dashed "Necesitamos más datos" card.
 */
export default function GeneralTab({ block, series, period, countingSince, whatsappSince, onSeeMap, fixedWidth, listingNames }: {
  listingNames: Record<string, string>
  block: Block
  series: Series | undefined
  period: PeriodKey
  countingSince: string | null | undefined
  whatsappSince: string | null | undefined
  onSeeMap: () => void
  fixedWidth?: number
}) {
  const pro = usePhonePro()
  const heatOk = block.heat?.status === 'ok'
  const arrivals = arrivalRows(block.sources, block.totals.seen)
  return (
    <div className="space-y-5" data-testid="analytics-general">
      <TotalsCards
        many
        phone={pro ? 'analitica' : false}
        block={block}
        period={period}
        countingSince={countingSince}
        whatsappSince={whatsappSince}
        publishedDay={null}
        isAll={false}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-stretch print:block print:space-y-5">
        <OpensTrend series={series} block={block} period={period} fixedWidth={fixedWidth} marks={block.marks} listingNames={listingNames} />
        {pro && <OnComputerNote />}
        <Funnel totals={block.totals} many whatsappFrom={block.whatsappFrom} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-[300px_minmax(0,1fr)_360px] print:block print:space-y-5">
        <PlacesCard block={block} onSeeMap={onSeeMap} />
        {heatOk
          ? <div className="min-w-0 *:h-full"><HeatMap heat={block.heat} title="A qué hora las abren" /></div>
          : (
            <DashedCard
              title="A qué hora las abren"
              icon={<Clock className="h-6 w-6" strokeWidth={1.8} />}
              line={block.heat && block.heat.status !== 'ok' ? opensWords(moreDataText('heat', block.heat)) : undefined}
              testId="analytics-heat"
            />
          )}
        {arrivals.kind === 'thin'
          ? (
            <DashedCard
              title="Cómo llegaron"
              icon={<Signpost className="h-6 w-6" strokeWidth={1.8} />}
              line={opensWords(arrivals.text)}
              testId="analytics-sources"
              className="lg:col-span-2 xl:col-span-1"
            />
          )
          : <div className="min-w-0 *:h-full lg:col-span-2 xl:col-span-1" data-testid="analytics-sources"><HowTheyArrived sources={block.sources} opens={block.totals.seen} many /></div>}
      </div>
    </div>
  )
}
