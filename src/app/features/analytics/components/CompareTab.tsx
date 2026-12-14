import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { GitCompare, Plus, X } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { Block, OwnerAnalytics, PeriodKey } from '../types'
import { fmt, shortDay } from '../words'
import { token } from '../tokens'
import { compareLines, compareRows, defaultCompareIds, MAX_COMPARE, per100Text, type ComparePoint } from '../propertyTab'
import DashedCard from './DashedCard'

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'

/**
 * The four series, in a fixed order that follows the slot (never the rank):
 * brand green, ink, brand orange, light green. Each also has its own line
 * pattern, so a colour is never the only way to tell them apart (dataviz:
 * secondary encoding — the brand green and ink sit outside the validator's
 * chroma/lightness band; CVD and normal-vision separation pass).
 */
export const SERIES = [
  { color: 'secondary', dash: undefined },
  { color: 'ink', dash: undefined },
  { color: 'primary', dash: '6 4' },
  { color: 'map-3', dash: '2 3' },
] as const

const solesM2 = (v: number | null) => (v === null ? '—' : `S/ ${fmt(v)}`)

function Swatch({ slot }: { slot: number }) {
  const s = SERIES[slot]!
  return (
    <svg aria-hidden="true" width="22" height="10" className="shrink-0">
      <line x1="1" y1="5" x2="21" y2="5" stroke={token(s.color)} strokeWidth="2.5" strokeDasharray={s.dash} strokeLinecap="round" />
    </svg>
  )
}

/**
 * NEG-07 (board w-an-compare) — Comparar: up to 4 homes on the same dates:
 * opens per day, then days listed, opens per 100 showings, saves, WhatsApp
 * and price per m². Every number is the one the home's own page shows.
 */
export default function CompareTab({ data, period, block, names }: {
  data: OwnerAnalytics
  period: PeriodKey
  block: Pick<Block, 'from' | 'to'>
  names: Record<string, string>
}) {
  const [picked, setPicked] = useState<string[] | null>(null)
  const ids = (picked ?? defaultCompareIds(data.listings, '30')).filter((id) => data.listings.some((l) => l.id === id))
  // Each home keeps its slot (colour and line) while others are added or removed.
  const [slots, setSlots] = useState<Record<string, number>>({})
  const slotOf = (id: string, k: number) => slots[id] ?? k
  const free = (taken: number[]) => [0, 1, 2, 3].find((s) => !taken.includes(s)) ?? 0

  if (data.listings.length < 2) {
    return (
      <DashedCard
        title="Comparar"
        icon={<GitCompare className="h-6 w-6" strokeWidth={1.8} />}
        line="Se compara desde dos propiedades publicadas."
        testId="analytics-compare-tab"
      />
    )
  }

  const assigned = Object.fromEntries(ids.map((id, k) => [id, slotOf(id, k)]))
  const rows = compareRows(data.listings, ids, period)
  const chosen = rows.map((r) => r.listing)
  const points = compareLines(chosen, data.series, block)
  const remove = (id: string) => { setSlots(assigned); setPicked(ids.filter((x) => x !== id)) }
  const add = (id: string) => {
    if (!id || ids.length >= MAX_COMPARE) return
    setSlots({ ...assigned, [id]: free(Object.values(assigned)) })
    setPicked([...ids, id])
  }
  const others = data.listings.filter((l) => !ids.includes(l.id))
  const axis = token('ink-tertiary')
  const nameOf = (id: string) => names[id] ?? data.listings.find((l) => l.id === id)?.name ?? ''

  return (
    <div className="space-y-5" data-testid="analytics-compare-tab">
      <div className="flex flex-wrap items-center gap-2">
        {ids.map((id) => (
          <span key={id} className="inline-flex h-10 max-w-full items-center gap-2 rounded-full border border-border bg-white pl-3 pr-1 text-sm text-ink">
            <Swatch slot={assigned[id] ?? 0} />
            <span className="truncate">{nameOf(id)}</span>
            <button
              type="button"
              onClick={() => remove(id)}
              aria-label={`Quitar ${nameOf(id)}`}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted ${FOCUS_RING}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </span>
        ))}
        {ids.length < MAX_COMPARE && others.length > 0 && (
          <label className="relative inline-flex h-10 items-center">
            <span className="sr-only">Agregar una propiedad (máximo 4)</span>
            <Plus aria-hidden="true" className="pointer-events-none absolute left-3 h-4 w-4 text-ink-secondary" />
            <select
              value=""
              onChange={(e) => add(e.target.value)}
              className={`h-10 w-[13.5rem] max-w-full appearance-none truncate rounded-full border border-border bg-white pl-9 pr-4 text-sm text-ink ${FOCUS_RING}`}
            >
              <option value="">Agregar (máximo 4)</option>
              {others.map((l) => <option key={l.id} value={l.id}>{nameOf(l.id)}</option>)}
            </select>
          </label>
        )}
      </div>

      {ids.length === 0 ? (
        <p className={`${CARD} px-5 py-8 text-center text-[15px] text-ink-secondary`}>Agrega hasta 4 propiedades para compararlas.</p>
      ) : (
        <>
          <section className={`${CARD} p-5 sm:p-7`} data-testid="compare-chart">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Las abrieron, por día</h2>
              <p className="text-sm text-ink-secondary">Mismas fechas para {ids.length === 1 ? 'la propiedad' : `las ${ids.length}`}</p>
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-secondary" aria-label="Leyenda">
              {ids.map((id) => <li key={id} className="inline-flex min-w-0 items-center gap-1.5"><Swatch slot={assigned[id] ?? 0} /><span className="truncate">{nameOf(id)}</span></li>)}
            </ul>
            <div className="mt-4 h-[220px] w-full sm:h-[240px]" role="img" aria-label={`Veces que las abrieron por día: ${ids.map(nameOf).join(', ')}`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke={token('border')} vertical={false} />
                  <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: axis, fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={28} />
                  <YAxis allowDecimals={false} tick={{ fill: axis, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
                  <Tooltip
                    labelFormatter={(d) => shortDay(String(d))}
                    formatter={(v, key) => [v === null || v === undefined ? '—' : `${fmt(Number(v))} ${Number(v) === 1 ? 'vez' : 'veces'}`, nameOf(String(key))]}
                    contentStyle={{ borderRadius: 10, borderColor: token('border'), fontSize: 13, color: token('ink') }}
                  />
                  {ids.map((id) => {
                    const s = SERIES[assigned[id] ?? 0]!
                    return <Line key={id} type="monotone" dataKey={id} stroke={token(s.color)} strokeWidth={2} strokeDasharray={s.dash} dot={false} connectNulls={false} isAnimationActive={false} />
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>
            {/* A table ignores overflow:hidden, so its sr-only box is a div (it widened the page on a phone). */}
            <div className="sr-only"><table>
              <caption>Veces que las abrieron por día</caption>
              <thead><tr><th scope="col">Día</th>{ids.map((id) => <th key={id} scope="col">{nameOf(id)}</th>)}</tr></thead>
              <tbody>
                {points.map((p: ComparePoint) => (
                  <tr key={p.day}><th scope="row">{shortDay(p.day)}</th>{ids.map((id) => <td key={id}>{p[id] === null ? '—' : String(p[id])}</td>)}</tr>
                ))}
              </tbody>
            </table></div>
          </section>

          <section className={`${CARD} px-5 py-1.5`} data-testid="compare-table">
            <h2 className="sr-only">Números de cada propiedad</h2>
            {/* Computer: a table. */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="border-b border-border text-left font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">
                    <th scope="col" className="py-3 pr-3 font-medium">Propiedad</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">Días publicada</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">Se mostró</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">La abrieron</th>
                    <th scope="col" className="px-3 py-3 font-medium">De cada 100 veces que se mostró</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">Guardaron</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">WhatsApp</th>
                    <th scope="col" className="py-3 pl-3 text-right font-medium">Precio por m²</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const max = Math.max(1, ...rows.map((x) => x.per100 ?? 0))
                    return (
                      <tr key={r.listing.id} className="border-b border-border last:border-0" data-testid={`compare-row-${r.listing.id}`}>
                        <th scope="row" className="py-3 pr-3 text-left font-medium text-ink">
                          <span className="inline-flex items-center gap-2"><Swatch slot={assigned[r.listing.id] ?? 0} />{nameOf(r.listing.id)}</span>
                        </th>
                        <td className="px-3 py-3 text-right tabular-nums">{r.days === null ? '—' : fmt(r.days)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{fmt(r.shown)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{fmt(r.seen)}</td>
                        <td className="px-3 py-3">
                          <span className="flex items-center gap-2">
                            <span className="h-2 w-[110px] overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
                              <span className="block h-full rounded-full bg-secondary" style={{ width: `${((r.per100 ?? 0) / max) * 100}%` }} />
                            </span>
                            <span className="tabular-nums" data-per100="">{per100Text(r.per100)}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{r.saved === null ? '—' : fmt(r.saved)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{r.whatsapp === null ? '—' : fmt(r.whatsapp)}</td>
                        <td className="whitespace-nowrap py-3 pl-3 text-right tabular-nums">{solesM2(r.pricePerM2)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {/* Phone: one block per home. */}
            <ul className="divide-y divide-border lg:hidden">
              {rows.map((r) => (
                <li key={r.listing.id} className="py-4">
                  <p className="flex items-center gap-2 font-medium text-ink"><Swatch slot={assigned[r.listing.id] ?? 0} /><span className="min-w-0 break-words">{nameOf(r.listing.id)}</span></p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
                    {([
                      ['Días publicada', r.days === null ? '—' : fmt(r.days)],
                      ['Se mostró', fmt(r.shown)],
                      ['La abrieron', fmt(r.seen)],
                      ['De cada 100 veces', per100Text(r.per100)],
                      ['Guardaron', r.saved === null ? '—' : fmt(r.saved)],
                      ['WhatsApp', r.whatsapp === null ? '—' : fmt(r.whatsapp)],
                      ['Precio por m²', solesM2(r.pricePerM2)],
                    ] as const).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2"><dt className="text-ink-secondary">{k}</dt><dd className="tabular-nums text-ink">{v}</dd></div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </section>
          <p className="font-serif text-xs font-light italic leading-snug text-ink-tertiary">
            De cada 100 veces que se mostró, cuántas la abrieron: el mismo número que en la página de cada propiedad. Precio por m²: el precio pedido, en soles. «—»: no lo tenemos para esa propiedad.
          </p>
        </>
      )}
    </div>
  )
}
