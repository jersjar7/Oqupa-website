import { lazy, Suspense, useMemo, useState } from 'react'
import { Map as MapIcon, Search } from 'lucide-react'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import type { Block, OwnerListing } from '../types'
import { districtRows, homesIn, lookedRows, provinceRows } from '../mapRows'
import { fmt, moreDataText } from '../words'
import { lookedRowsNational, nationalRows, peruShaded } from '../pe08Rows'
import { outlinesUrlFor, PERU_OUTLINES_URL, usePlaceNames } from '../usePlaceNames'
import DashedCard from './DashedCard'
import PlacesPanel, { Bars } from './PlacesPanel'
import MapLegend from './MapLegend'
import { Shape } from './AnalyticsSkeleton'
import type { Describe } from './DistrictMap'

const DistrictMap = lazy(() => import('./DistrictMap'))

export type MapMode = 'distritos' | 'calor' | 'region'
const modes = (peruWide: boolean): Array<{ value: MapMode; label: string }> => [
  { value: 'distritos', label: 'Distritos' },
  { value: 'calor', label: 'Calor' },
  // PE-08 (G4): with the whole of Peru open, «Región» is «Perú» — the country by departamento.
  { value: 'region', label: peruWide ? 'Perú' : 'Región' },
]

const MAP_BOX = 'h-[360px] sm:h-[480px] lg:h-[600px]'
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0)
const searchesWord = (n: number) => (n === 1 ? 'búsqueda' : 'búsquedas')
const opensWord = (n: number) => (n === 1 ? 'apertura' : 'aperturas')

/** The line when the place rows cannot be shown: not recorded yet, or a record from before them. */
export function placesMissingLine(block: Block): string {
  const p = block.places
  if (!p || p.status === 'not-recorded') return moreDataText('places', { status: 'not-recorded' }).replace(/^Necesitamos más datos\.\s*/, '')
  return 'Se muestra cuando al menos 3 personas abren desde un distrito.'
}

function MapFrame({ children, overlay, legend, empty }: { children: React.ReactNode; overlay?: React.ReactNode; legend?: React.ReactNode; empty?: string }) {
  return (
    <div className="relative min-w-0">
      <Suspense fallback={<Shape className={`w-full ${MAP_BOX} rounded-[16px]`} />}>{children}</Suspense>
      {overlay && <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-80px)] sm:max-w-[290px] rounded-[14px] bg-white px-4 py-3 shadow-light">{overlay}</div>}
      {empty && <div className="pointer-events-none absolute left-4 right-16 top-4"><p className="mx-auto inline-block rounded-[14px] bg-white px-4 py-3 text-[15px] text-ink shadow-light">{empty}</p></div>}
      {!empty && legend && <div className="pointer-events-none absolute bottom-8 left-3 rounded-[12px] bg-white px-3.5 py-2.5 shadow-light">{legend}</div>}
    </div>
  )
}

/**
 * NEG-06 (boards w-an-map, w-an-heat, w-an-region) — Analítica → Mapa:
 * Distritos (where people opened your homes from), Calor (where people look
 * on the map, all of Oqupa) and Región (the district rows, one level up).
 */
export default function MapTab({ block, listings, mode: given, onMode }: {
  block: Block
  listings: OwnerListing[]
  mode?: MapMode
  onMode?: (m: MapMode) => void
}) {
  const [own, setOwn] = useState<MapMode>('distritos')
  const mode = given ?? own
  const setMode = onMode ?? setOwn
  const opens = block.totals.seen
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const { names, index } = usePlaceNames(peruWide)
  const d = useMemo(() => {
    const three = peruWide ? nationalRows(block.places, names, opens) : null
    return three && three.kind === 'rows' ? three : districtRows(block.places)
  }, [block.places, peruWide, names, opens])
  const frame = d.kind === 'rows' && d.national ? d.national.frame : 'PE20'
  const looked = useMemo(() => (peruWide ? lookedRowsNational(block.looked, names, frame) : lookedRows(block.looked)), [block.looked, peruWide, names, frame])
  const frameName = names.department(frame) ?? 'Piura'
  const outlines = peruWide ? outlinesUrlFor(frame, index) : undefined

  const switcher = (
    <SegmentedControl label="Mapa" options={modes(peruWide)} value={mode} onChange={setMode} className="w-[330px] max-w-full" />
  )

  let body: React.ReactNode
  if (mode === 'calor') {
    if (looked.kind === 'thin') {
      body = (
        <DashedCard
          title="Dónde miran el mapa"
          icon={<Search className="h-6 w-6" strokeWidth={1.8} />}
          line={looked.looked.status === 'not-recorded' ? 'Todavía no registramos las búsquedas en el mapa.' : 'Se muestra desde 20 búsquedas en el mapa.'}
          testId="analytics-heatmap"
        />
      )
    } else {
      const top = looked.rows[0]
      const mine = top ? homesIn(listings, top.key) : 0
      const describe = (key: string): Describe | null => {
        const n = looked.shaded[key]
        return n ? { title: names.district(key) ?? key, line: `${fmt(n)} ${searchesWord(n)}` } : null
      }
      body = (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start" data-testid="analytics-heatmap">
          <MapFrame
            overlay={<><p className="font-sans text-sm font-medium text-ink">Dónde miran el mapa</p><p className="text-[13px] text-ink-secondary">Los colores más fuertes, donde más buscan.</p></>}
            legend={<MapLegend tone="heat" low="Poco" high="Mucho" />}
          >
            <DistrictMap level="district" shaded={looked.shaded} tone="heat" describe={describe} className={MAP_BOX} outlinesUrl={outlines ?? undefined} frame={frame} label={`Mapa de calor de ${frameName}: búsquedas en el mapa por distrito, ${looked.rows.length ? `la mayor en ${top?.label}` : 'pocos datos'}`} />
          </MapFrame>
          <div className="space-y-5">
            <section className="rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-6">
              <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Distritos que más miran</h2>
              <p className="mt-1 text-sm text-ink-secondary">{fmt(looked.n)} {searchesWord(looked.n)} en el mapa de Oqupa, de todas las personas</p>
              <div className="mt-4"><Bars rows={looked.rows} unit={searchesWord} testId="analytics-looked-bars" /></div>
              <p className="mt-4 font-serif text-xs font-light italic leading-snug text-ink-tertiary">Por distrito, nunca más fino. Un distrito con menos de 3 búsquedas no se muestra.</p>
            </section>
            {top && (
              <section className="rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-6" data-testid="analytics-homes-there">
                <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Tus propiedades ahí</h2>
                <p className="mt-2 text-[15px] text-ink">
                  En {top.label}, el distrito que más miran, tienes {fmt(mine)} de tus {fmt(listings.length)} {listings.length === 1 ? 'propiedad' : 'propiedades'}.
                </p>
              </section>
            )}
          </div>
        </div>
      )
    }
  } else if (d.kind === 'none') {
    body = (
      <DashedCard
        title="Desde dónde las abrieron"
        icon={<MapIcon className="h-6 w-6" strokeWidth={1.8} />}
        line={placesMissingLine(block)}
        testId="analytics-placesmap"
      />
    )
  } else {
    const region = mode === 'region'
    const perú = region && d.national !== undefined
    const rows = region && !perú ? provinceRows(d) : d
    const shaded = perú ? peruShaded(d) : rows.shaded
    const describe = (key: string): Describe | null => {
      if (perú) {
        const n = shaded[key]
        return n ? { title: names.department(key) ?? key, line: `${fmt(n)} ${opensWord(n)} · ${pct(n, d.located)}%` } : null
      }
      const r = rows.rows.find((x) => x.key === key)
      return r ? { title: r.label, line: `${fmt(r.value)} ${opensWord(r.value)} · ${r.pct}%` } : null
    }
    const label = perú
      ? `Mapa de Perú por departamento: ${Object.entries(shaded).map(([k, v]) => `${names.department(k) ?? k} ${v}`).join(', ') || 'pocos datos'}`
      : `Mapa de ${frameName} por ${region ? 'provincia' : 'distrito'}: ${rows.rows.length ? rows.rows.map((r) => `${r.label} ${r.value}`).join(', ') : 'pocos datos'}`
    body = (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_376px] lg:items-start" data-testid="analytics-placesmap">
        <MapFrame
          legend={<MapLegend />}
          overlay={d.national
            ? (
              <>
                <p className="font-sans text-sm font-medium text-ink">Departamento de {frameName}</p>
                <p className="text-[13px] text-ink-secondary">{fmt(rows.rows.reduce((s, r) => s + r.value, 0) + rows.other)} {opensWord(2)} · {pct(rows.rows.reduce((s, r) => s + r.value, 0) + rows.other, d.located)}%</p>
                <p className="text-[13px] text-ink-secondary">Donde están tus propiedades</p>
              </>
            )
            : undefined}
          empty={Object.keys(shaded).length > 0 ? undefined : 'Ningún distrito tiene todavía 3 personas o más.'}
        >
          {peruWide && !perú && !outlines
            ? <Shape className={`w-full ${MAP_BOX} rounded-[16px]`} />
            : (
              <DistrictMap
                level={perú ? 'department' : region ? 'province' : 'district'}
                shaded={shaded}
                describe={describe}
                className={MAP_BOX}
                outlinesUrl={perú ? PERU_OUTLINES_URL : outlines ?? undefined}
                frame={frame}
                outlineCode={perú ? frame : undefined}
                label={label}
              />
            )}
        </MapFrame>
        <PlacesPanel rows={rows} opens={opens} />
      </div>
    )
  }

  return (
    <div className="space-y-4" data-testid="analytics-map-tab" data-mode={mode}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {switcher}
        {mode === 'calor' && <p className="text-sm text-ink-secondary">Todo Oqupa, no solo tus propiedades</p>}
      </div>
      {body}
    </div>
  )
}
