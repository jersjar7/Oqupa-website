import { ShieldCheck } from 'lucide-react'
import type { DistrictRows, PlaceRow } from '../mapRows'
import { fmt } from '../words'

type Rows = Extract<DistrictRows, { kind: 'rows' }>
const opensWord = (n: number) => (n === 1 ? 'apertura' : 'aperturas')

/** "Con ubicación: 38 de 420 aperturas"; in three parts (PE-08): "Sabemos el lugar de 112 de 420 aperturas". */
export function locatedLine(r: Pick<Rows, 'located' | 'total' | 'national'>): string {
  return `${r.national ? 'Sabemos el lugar de' : 'Con ubicación:'} ${fmt(r.located)} de ${fmt(r.total)} ${opensWord(r.total)}`
}

export function Bars({ rows, unit, testId, scale }: { rows: PlaceRow[]; unit?: (n: number) => string; testId?: string; scale?: number }) {
  const top = Math.max(1, scale ?? 0, ...rows.map((r) => r.value))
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
  if (rows.national) return <NationalPlacesPanel rows={rows} opens={opens} />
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

const GROUP = 'font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary'

/** A row that is not a place of its own: the merged one, Fuera del Perú, Sin ubicación. */
function Line({ label, note, value, row }: { label: string; note?: string; value: number; row: string }) {
  return (
    <div className="mt-3 flex items-baseline justify-between gap-3 text-[15px]" data-row={row}>
      <span className="text-ink">{label}{note && <span className="block text-[13px] text-ink-tertiary">{note}</span>}</span>
      <span className="tabular-nums text-ink">{fmt(value)}</span>
    </div>
  )
}

/**
 * PE-08 (boards w-an-map, w-an-region after ADR-096) — «Las abrieron desde» in
 * three parts: the listings' departamento by district, the rest of Peru one line
 * per departamento (never its districts), and «Fuera del Perú» (never the
 * country). A place with fewer than 3 people joins «Otros…». The rows add up to
 * Las abrieron.
 */
function NationalPlacesPanel({ rows, opens }: { rows: Rows; opens: number }) {
  const p = rows.national!
  const rest = p.departments.length > 0 || p.otherDepartments > 0
  // One scale for every bar: a 3 beside a 45 is never a full bar.
  const scale = Math.max(1, ...rows.rows.map((r) => r.value), ...p.departments.map((r) => r.value), ...p.away.map((r) => r.value))
  return (
    <section className="min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-6" data-testid="analytics-places-rows">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Las abrieron desde</h2>
      <p className="mt-1 text-sm text-ink-secondary">{locatedLine(rows)}</p>
      <p className={`mt-4 ${GROUP}`}>Departamento de {p.frameName}, por distrito</p>
      <div className="mt-3">
        {rows.named
          ? <Bars rows={rows.rows} testId="analytics-place-bars" scale={scale} />
          : <p className="text-[15px] text-ink-secondary">Todavía ningún distrito por separado.</p>}
      </div>
      {rows.other > 0 && <Line label={`Otros distritos de ${p.frameName}`} note="menos de 3 personas cada uno" value={rows.other} row="other" />}
      {(rest || p.away.length > 0) && (
        <div className="mt-5 border-t border-border pt-4">
          <p className={GROUP}>Resto del Perú, por departamento</p>
          <div className="mt-3" data-testid="analytics-department-bars">
            <Bars rows={[...p.departments, ...p.away]} scale={scale} />
          </div>
          {p.otherDepartments > 0 && <Line label="Otros departamentos" note="menos de 3 personas cada uno" value={p.otherDepartments} row="other-departments" />}
        </div>
      )}
      {p.abroad > 0 && (
        <div className="mt-4 border-t border-border pt-1">
          <Line label="Fuera del Perú" value={p.abroad} row="abroad" />
        </div>
      )}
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
        Fuera del departamento de {p.frameName}, solo el departamento, nunca el distrito. Fuera del Perú, nunca el país.
      </p>
    </section>
  )
}
