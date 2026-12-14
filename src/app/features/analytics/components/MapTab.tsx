import { lazy, Suspense, useMemo, useState } from 'react'
import { Map as MapIcon, Search } from 'lucide-react'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import { districtNameOf } from '@/lib/districtCodes'
import type { Block, OwnerListing } from '../types'
import { districtRows, homesIn, lookedRows, provinceRows } from '../mapRows'
import { fmt, moreDataText } from '../words'
import DashedCard from './DashedCard'
import PlacesPanel, { Bars } from './PlacesPanel'
import MapLegend from './MapLegend'
import { Shape } from './AnalyticsSkeleton'
import type { Describe } from './DistrictMap'

const DistrictMap = lazy(() => import('./DistrictMap'))

export type MapMode = 'distritos' | 'calor' | 'region'
const MODES: Array<{ value: MapMode; label: string }> = [
  { value: 'distritos', label: 'Distritos' },
  { value: 'calor', label: 'Calor' },
  { value: 'region', label: 'Región' },
]

const MAP_BOX = 'h-[360px] sm:h-[480px] lg:h-[600px]'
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
  const d = useMemo(() => districtRows(block.places), [block.places])
  const looked = useMemo(() => lookedRows(block.looked), [block.looked])

  const switcher = (
    <SegmentedControl label="Mapa" options={MODES} value={mode} onChange={setMode} className="w-[330px] max-w-full" />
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
        return n ? { title: districtNameOf(key) ?? key, line: `${fmt(n)} ${searchesWord(n)}` } : null
      }
      body = (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start" data-testid="analytics-heatmap">
          <MapFrame
            overlay={<><p className="font-sans text-sm font-medium text-ink">Dónde miran el mapa</p><p className="text-[13px] text-ink-secondary">Los colores más fuertes, donde más buscan.</p></>}
            legend={<MapLegend tone="heat" low="Poco" high="Mucho" />}
          >
            <DistrictMap level="district" shaded={looked.shaded} tone="heat" describe={describe} className={MAP_BOX} label={`Mapa de calor de Piura: búsquedas en el mapa por distrito, ${looked.rows.length ? `la mayor en ${top?.label}` : 'pocos datos'}`} />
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
    const rows = region ? provinceRows(d) : d
    const describe = (key: string): Describe | null => {
      const r = rows.rows.find((x) => x.key === key)
      return r ? { title: r.label, line: `${fmt(r.value)} ${opensWord(r.value)} · ${r.pct}%` } : null
    }
    body = (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_376px] lg:items-start" data-testid="analytics-placesmap">
        <MapFrame legend={<MapLegend />} empty={rows.rows.some((r) => rows.shaded[r.key] !== undefined) ? undefined : 'Ningún distrito tiene todavía 3 personas o más.'}>
          <DistrictMap
            level={region ? 'province' : 'district'}
            shaded={rows.shaded}
            describe={describe}
            className={MAP_BOX}
            label={`Mapa de Piura por ${region ? 'provincia' : 'distrito'}: ${rows.rows.length ? rows.rows.map((r) => `${r.label} ${r.value}`).join(', ') : 'pocos datos'}`}
          />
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
