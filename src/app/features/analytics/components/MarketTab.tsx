import { lazy, Suspense, useMemo, useState } from 'react'
import { ChevronDown, MapPin, Store } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { Market } from '../types'
import { fmt, shortDay } from '../words'
import { marketRows } from '../propertyTab'
import { departmentMarket } from '../pe08Rows'
import { outlinesUrlFor, usePlaceNames } from '../usePlaceNames'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import DashedCard from './DashedCard'
import MapLegend from './MapLegend'
import { Shape } from './AnalyticsSkeleton'
import type { Describe } from './DistrictMap'

const DistrictMap = lazy(() => import('./DistrictMap'))

type Side = 'venta' | 'alquiler'
const SIDES: Array<{ value: Side; label: string }> = [{ value: 'venta', label: 'Venta' }, { value: 'alquiler', label: 'Alquiler' }]
const MAP_BOX = 'h-[360px] sm:h-[480px] lg:h-[560px]'
const dash = (v: number | null, f: (n: number) => string = fmt) => (v === null ? '—' : f(v))

/**
 * NEG-07 (board w-an-market) — Mercado por distrito: asking prices per m²,
 * homes listed, new listings and days until marked sold or rented, from the
 * listings on Oqupa (NEG-02, built nightly by the server). A district with
 * fewer than 5 homes, or from fewer than 3 accounts, stays uncoloured with
 * "—": the server sends it no number.
 */
export default function MarketTab({ market, frame = 'PE20' }: { market: Market | undefined; frame?: string }) {
  const [side, setSide] = useState<Side>('venta')
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  // PE-08 (G13): Mercado is the market of one departamento, chosen with the chip before Venta / Alquiler.
  const [department, setDepartment] = useState(frame)
  const { names, index } = usePlaceNames(peruWide)
  const national = useMemo(() => (peruWide ? departmentMarket(market, department, side) : null), [peruWide, market, department, side])
  const m = useMemo(() => (national ? (national.kind === 'rows' ? national : { rows: [], shaded: {} }) : marketRows(market, side)), [national, market, side])
  const deptName = names.department(department) ?? 'Piura'
  const outlines = peruWide ? outlinesUrlFor(department, index) : undefined

  const chip = peruWide && index
    ? (
      <label className="relative inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white pl-3 pr-8 text-sm font-medium text-ink">
        <MapPin aria-hidden="true" className="h-4 w-4 text-ink-secondary" strokeWidth={1.8} />
        <span className="sr-only">Departamento</span>
        <select
          aria-label="Departamento"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className={`absolute inset-0 w-full cursor-pointer appearance-none rounded-full bg-transparent pl-9 pr-8 text-sm font-medium text-transparent [&>option]:text-ink ${FOCUS_RING}`}
          data-testid="market-department"
        >
          {index.departmentCodes.map((c) => <option key={c} value={c}>{index.departmentName(c)}</option>)}
        </select>
        <span aria-hidden="true">{deptName}</span>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 h-4 w-4 text-ink-secondary" strokeWidth={1.8} />
      </label>
    )
    : null

  if (national && national.kind === 'thin') {
    return (
      <div className="space-y-4" data-testid="analytics-market" data-side={side}>
        <div className="flex flex-wrap items-center gap-3">{chip}</div>
        <DashedCard
          title={`Mercado en ${deptName}`}
          icon={<Store className="h-6 w-6" strokeWidth={1.8} />}
          line={`Todavía no hay 5 casas de 3 dueños distintos en ningún distrito de ${deptName}.`}
          testId="analytics-market-thin"
        />
      </div>
    )
  }

  if (!market || market.status !== 'ok' || m.rows.length === 0) {
    return (
      <DashedCard
        title="Mercado por distrito"
        icon={<Store className="h-6 w-6" strokeWidth={1.8} />}
        line={!market || market.status !== 'ok' ? 'Lo calculamos cada noche; aparece mañana.' : 'Todavía no hay casas publicadas en ningún distrito.'}
        testId="analytics-market"
      />
    )
  }
  const sold = side === 'venta' ? 'vendida' : 'alquilada'
  const listed = side === 'venta' ? 'En venta' : 'En alquiler'
  const describe = (code: string): Describe | null => {
    const r = m.rows.find((x) => x.code === code)
    return r && r.price !== null ? { title: r.name, line: `S/. ${fmt(r.price)} por m² · ${fmt(r.homes ?? 0)} ${side === 'venta' ? 'en venta' : 'en alquiler'}` } : null
  }
  const anyPrice = Object.keys(m.shaded).length > 0

  return (
    <div className="space-y-4" data-testid="analytics-market" data-side={side}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {chip}
        {/* Selected Venta / Alquiler is green (brand rules), as the period switch. */}
        <div role="group" aria-label="Operación" className="inline-flex rounded-full border border-border bg-white p-1">
          {SIDES.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={side === o.value}
              onClick={() => setSide(o.value)}
              className={`h-9 rounded-full px-5 text-sm font-medium ${side === o.value ? 'bg-secondary text-white' : 'text-text-secondary hover:text-text-primary'} ${FOCUS_RING}`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-ink-secondary">Todo Oqupa{market.day ? ` · actualizado el ${shortDay(market.day)}` : ''}</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start">
        <div className="relative min-w-0">
          <Suspense fallback={<Shape className={`w-full ${MAP_BOX} rounded-[16px]`} />}>
            {peruWide && !outlines ? <Shape className={`w-full ${MAP_BOX} rounded-[16px]`} /> : <DistrictMap
              level="district"
              shaded={m.shaded}
              describe={describe}
              className={MAP_BOX}
              outlinesUrl={outlines ?? undefined}
              frame={department}
              label={`Mapa de ${deptName}: precio pedido por m² por distrito, ${side}. ${m.rows.filter((r) => r.price !== null).map((r) => `${r.name} S/. ${fmt(r.price as number)}`).join(', ') || 'pocos datos'}`}
            />}
          </Suspense>
          {anyPrice
            ? (
              <div className="pointer-events-none mt-3 rounded-[12px] bg-white px-3.5 py-2.5 shadow-light sm:absolute sm:bottom-8 sm:left-3 sm:mt-0">
                <p className="mb-1.5 text-[13px] font-medium text-ink">Precio pedido por m²</p>
                <MapLegend low="Más bajo" high="Más alto" empty={false} />
                <p className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-secondary">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm border border-border bg-map-empty" />
                  Sin color: pocos datos
                </p>
              </div>
            )
            : <div className="pointer-events-none absolute left-4 right-16 top-4"><p className="inline-block rounded-[14px] bg-white px-4 py-3 text-[15px] text-ink shadow-light">Ningún distrito tiene todavía 5 casas con precio.</p></div>}
        </div>
        <section className="min-w-0 rounded-[20px] border border-border bg-white px-5 py-2 shadow-light">
          <h2 className="sr-only">Mercado por distrito</h2>
          <div>
            <table className="w-full text-sm sm:text-[15px]">
              <thead>
                <tr className="border-b border-border text-left font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">
                  <th scope="col" className="py-3 pr-2 align-bottom font-medium">Distrito</th>
                  <th scope="col" className="px-1.5 py-3 text-right align-bottom font-medium sm:px-2">S/ por m²</th>
                  <th scope="col" className="px-1.5 py-3 text-right align-bottom font-medium sm:px-2">{listed}</th>
                  <th scope="col" className="px-1.5 py-3 text-right align-bottom font-medium sm:px-2">Nuevas</th>
                  <th scope="col" className="py-3 pl-1.5 text-right align-bottom font-medium sm:pl-2">Días hasta {side === 'venta' ? 'venderse' : 'alquilarse'}</th>
                </tr>
              </thead>
              <tbody>
                {m.rows.map((r) => (
                  <tr key={r.code} className="border-b border-border last:border-0" data-testid={`market-row-${r.code}`}>
                    <th scope="row" className="py-2.5 pr-2 text-left font-normal text-ink">{r.name}</th>
                    <td className="px-1.5 py-2.5 text-right tabular-nums sm:px-2">{dash(r.price)}</td>
                    <td className="px-1.5 py-2.5 text-right tabular-nums sm:px-2">{dash(r.homes)}</td>
                    <td className="px-1.5 py-2.5 text-right tabular-nums sm:px-2">{dash(r.newListings)}</td>
                    <td className="py-2.5 pl-1.5 text-right tabular-nums sm:pl-2">{dash(r.days)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <p className="font-serif text-xs font-light italic leading-snug text-ink-tertiary">
        Precios pedidos en Oqupa, no lo que finalmente se pagó: la mediana por m² de casas y departamentos, en soles. Nuevas: publicadas en los últimos 30 días.
        Días hasta {side === 'venta' ? 'venderse' : 'alquilarse'}: mediana desde que se publicó hasta que se marcó {sold}, en el último año.
        «—»: pocos datos. Cada cifra sale de al menos 5 casas de al menos 3 dueños o inmobiliarias.
      </p>
    </div>
  )
}
