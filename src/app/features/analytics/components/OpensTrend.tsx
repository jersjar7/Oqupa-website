import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartLine } from 'lucide-react'
import type { Block, Marks, PeriodKey, Series } from '../types'
import { trendCompare, type ComparePoint } from '../mapRows'
import { fmt, shortDay } from '../words'
import { token } from '../tokens'
import DashedCard from './DashedCard'
import { usePhonePro } from '@/app/components/shell/phonePro'

const MARK_WORDS: Record<string, string> = {
  'price-down': 'bajaste el precio',
  'price-up': 'subiste el precio',
  photos: 'fotos nuevas',
}
const LISTED_MARKS = 6

const times = (n: number) => `${fmt(n)} ${n === 1 ? 'vez' : 'veces'}`

/** "El día con más: 24 nov, 5 veces." — all the listings together; a tie names the latest day. */
export function busiestText(points: ComparePoint[]): string | null {
  if (!points.length) return null
  let best: ComparePoint | null = null
  for (const p of points) if (!best || p.seen >= best.seen) best = p
  if (!best || best.seen <= 0) return 'Ningún día las abrieron: 0 veces en estos días.'
  return `El día con más: ${shortDay(best.day)}, ${times(best.seen)}.`
}

function Tip({ active, payload }: { active?: boolean; payload?: Array<{ payload: ComparePoint }> }) {
  const p = active ? payload?.[0]?.payload : undefined
  if (!p) return null
  return (
    <div className="rounded-[10px] border border-border bg-white px-3 py-2 text-sm text-ink shadow-light">
      <p className="font-medium">{shortDay(p.day)}: {times(p.seen)}</p>
      {p.before !== null && <p className="text-ink-secondary">El mismo día del periodo anterior: {times(p.before)}</p>}
    </div>
  )
}

/**
 * NEG-06 (board w-an-general) — Las abrieron, por día: this period in green,
 * the period before dashed, when there is one to compare with (the totals above
 * say once when there is none).
 */
export default function OpensTrend({ series, block, period, fixedWidth, marks, listingNames = {} }: {
  series: Series | undefined
  /** The price changes, as the old Tendencia marked them: a dotted line each and their list below. */
  marks?: Marks
  listingNames?: Record<string, string>
  block: Pick<Block, 'from' | 'to' | 'previous'>
  period: PeriodKey
  fixedWidth?: number
}) {
  const { points, compare } = trendCompare(series, block)
  // m-w-stats: the legend under the chart, «Estos 30 días» and «Antes».
  const pro = usePhonePro()
  if (!points.length) {
    return <DashedCard title="Las abrieron, por día" icon={<ChartLine className="h-6 w-6" strokeWidth={1.8} />} line="Aparece desde el primer día contado." testId="analytics-trend" />
  }
  const green = token('secondary')
  const before = token('ink-tertiary')
  const grid = token('border')
  const axis = token('ink-tertiary')
  const first = points[0]
  const last = points[points.length - 1]
  const label = `Veces que las abrieron por día, del ${first ? shortDay(first.day) : ''} al ${last ? shortDay(last.day) : ''}`
  const busiest = busiestText(points)
  // One mark per day and kind, whatever the number of listings it touched.
  const byDay = new Map<string, { day: string; kind: string; ids: string[] }>()
  for (const m of marks?.list ?? []) {
    if (m.day < block.from || m.day > block.to) continue
    const key = `${m.day}|${m.kind}`
    const hit = byDay.get(key)
    if (hit) hit.ids.push(m.listingId)
    else byDay.set(key, { day: m.day, kind: m.kind, ids: [m.listingId] })
  }
  const markList = [...byDay.values()]
  return (
    <section className="min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-7" data-testid="analytics-trend">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Las abrieron, por día</h2>
        {!pro && (
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-secondary">
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-[3px] w-5 rounded-full bg-secondary" />Estos {period} días</span>
            {compare && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-5 border-t-2 border-dashed border-ink-tertiary" />Los {period} días anteriores</span>}
          </p>
        )}
      </div>
      <div className="mt-4 h-[200px] w-full sm:h-[220px]" role="img" aria-label={label}>
        <ResponsiveContainer width={fixedWidth ?? '100%'} height="100%">
          <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: axis, fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={28} />
            <YAxis allowDecimals={false} tick={{ fill: axis, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
            <Tooltip content={<Tip />} />
            {compare && <Line type="monotone" dataKey="before" stroke={before} strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
            {markList.map((m) => <ReferenceLine key={`${m.day}-${m.kind}`} x={m.day} stroke={axis} strokeDasharray="3 3" />)}
            <Area type="monotone" dataKey="seen" stroke={green} strokeWidth={2.4} fill={green} fillOpacity={0.1} isAnimationActive={false} dot={points.length <= 7 ? { r: 4, fill: green, strokeWidth: 0 } : false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {pro && (
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[16px] text-ink" data-testid="trend-legend">
          <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-[4px] w-6 rounded-full bg-secondary" />Estos {period} días</span>
          {compare && <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-[3px] w-6 rounded-full bg-ink-tertiary" />Antes</span>}
        </p>
      )}
      {/* The same numbers for screen readers. */}
      <table className="sr-only">
        <caption>Veces que las abrieron por día</caption>
        <thead><tr><th scope="col">Día</th><th scope="col">Estos días</th>{compare && <th scope="col">Periodo anterior</th>}</tr></thead>
        <tbody>
          {points.map((p) => <tr key={p.day}><th scope="row">{shortDay(p.day)}</th><td>{p.seen}</td>{compare && <td>{p.before}</td>}</tr>)}
        </tbody>
      </table>
      {busiest && <p className="mt-3 text-[15px] text-ink-secondary">{busiest}</p>}
      {markList.length > 0 && (
        <ul className="mt-2 space-y-1 text-[13px] text-ink-secondary" aria-label="Cambios de precio y fotos">
          {markList.slice(-LISTED_MARKS).map((m) => (
            <li key={`${m.day}-${m.kind}`}>
              {shortDay(m.day)}: {MARK_WORDS[m.kind] ?? ''} — {m.ids.map((id) => listingNames[id] ?? 'una propiedad').join(', ')}
            </li>
          ))}
          {markList.length > LISTED_MARKS && <li>y {markList.length - LISTED_MARKS} cambios anteriores</li>}
        </ul>
      )}
    </section>
  )
}
