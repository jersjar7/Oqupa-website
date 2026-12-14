import { ShieldCheck } from 'lucide-react'
import type { DistrictRows, PlaceRow } from '../mapRows'
import { fmt } from '../words'

type Rows = Extract<DistrictRows, { kind: 'rows' }>
const opensWord = (n: number) => (n === 1 ? 'apertura' : 'aperturas')

/** "Con ubicación: 38 de 420 aperturas". */
export function locatedLine(r: Pick<Rows, 'located' | 'total'>): string {
  return `Con ubicación: ${fmt(r.located)} de ${fmt(r.total)} ${opensWord(r.total)}`
}

export function Bars({ rows, unit, testId }: { rows: PlaceRow[]; unit?: (n: number) => string; testId?: string }) {
  const top = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3" data-testid={testId}>
      {rows.map((r, i) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-[15px]">
            <span data-label="" className="min-w-0 truncate text-ink">{r.label}</span>
            <span data-value="" className="shrink-0 tabular-nums text-ink">
              {fmt(r.value)}{unit ? ` ${unit(r.value)}` : ''}
              {!unit && <span className="ml-2 text-sm text-ink-tertiary">{r.pct}%</span>}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
            <div className={`h-full rounded-full ${i === 0 ? 'bg-green-d' : 'bg-secondary'}`} style={{ width: `${(r.value / top) * 100}%` }} />
          </div>
          {r.detail && <p className="mt-1 text-[13px] text-ink-secondary">{r.detail}</p>}
        </li>
      ))}
    </ul>
  )
}

/**
 * NEG-06 (boards w-an-map, w-an-region) — "Las abrieron desde": the places the
 * server named (3 people or more, AN-00), Otros distritos, Sin ubicación. The
 * rows add up to Las abrieron.
 */
export default function PlacesPanel({ rows, opens, otherLabel = 'Otros distritos' }: { rows: Rows; opens: number; otherLabel?: string }) {
  return (
    <section className="min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-6" data-testid="analytics-places-rows">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Las abrieron desde</h2>
      <p className="mt-1 text-sm text-ink-secondary">{locatedLine(rows)}</p>
      <div className="mt-4">
        {rows.named
          ? <Bars rows={rows.rows} testId="analytics-place-bars" />
          : <p className="text-[15px] text-ink-secondary">Todavía ningún distrito por separado.</p>}
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-border pt-3 text-[15px]" data-row="other">
        <span className="text-ink">{otherLabel}<span className="block text-[13px] text-ink-tertiary">menos de 3 personas cada uno</span></span>
        <span className="tabular-nums text-ink">{fmt(rows.other)}</span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3 text-[15px] text-ink-secondary" data-row="none">
        <span>Sin ubicación</span>
        <span className="tabular-nums">{fmt(rows.none)}</span>
      </div>
      <p className="mt-4 font-serif text-xs font-light italic leading-snug text-ink-tertiary">
        {rows.total === opens
          ? `Suman las ${fmt(opens)} veces que las abrieron.`
          : `Suman ${fmt(rows.total)} aperturas.`}
        {' '}Sin ubicación: quien había iniciado sesión, no compartió su ubicación o abrió desde lugares con menos de 3 personas en total.
      </p>
      <p className="mt-3 flex items-start gap-2 text-[13px] text-ink-secondary">
        <ShieldCheck aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-secondary" strokeWidth={2} />
        Solo distritos, nunca la ubicación exacta.
      </p>
    </section>
  )
}
