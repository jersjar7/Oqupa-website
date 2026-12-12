import type { Heat } from '../types'
import { bestTimeText, DAY_SHORT, moreDataText, slotText } from '../words'
import Section, { MoreData } from './Section'

/** Cuándo miran tus propiedades — 7 days × 12 two-hour slots, Lima time. */
export default function HeatMap({ heat: given, title = 'Cuándo miran tus propiedades' }: { heat: Heat | undefined; title?: string }) {
  const heat: Heat = given ?? { status: 'too-few', n: 0, min: 20 }
  if (heat.status !== 'ok' || !Array.isArray(heat.cells) || heat.cells.length !== 84) {
    return (
      <Section title={title} testId="analytics-heat">
        <MoreData text={moreDataText('heat', heat.status === 'ok' ? { status: 'too-few', n: heat.n, min: 20 } : heat)} />
      </Section>
    )
  }
  const max = Math.max(1, ...heat.cells)
  const rows = Array.from({ length: 7 }, (_, d) => heat.cells.slice(d * 12, d * 12 + 12))
  return (
    <Section
      title={title}
      testId="analytics-heat"
      subtitle={<>Más interés <strong className="font-medium text-text-primary">{bestTimeText(heat.best)}</strong> — buen momento para compartir tu anuncio.</>}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[240px] border-separate border-spacing-1" aria-label="Vistas por día de la semana y hora">
          <thead>
            <tr>
              <td />
              {Array.from({ length: 12 }, (_, s) => (
                <th key={s} scope="col" className="text-left text-[11px] font-normal text-text-tertiary">
                  <span aria-hidden="true">{s % 2 === 0 ? `${s * 2} h` : ''}</span>
                  <span className="sr-only">{slotText(s)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, d) => (
              <tr key={DAY_SHORT[d]}>
                <th scope="row" className="w-10 pr-1 text-left text-xs font-normal text-text-secondary">{DAY_SHORT[d]}</th>
                {row.map((n, s) => (
                  <td
                    key={s}
                    title={`${DAY_SHORT[d]} ${slotText(s)}: ${n} ${n === 1 ? 'vista' : 'vistas'}`}
                    className="h-7 rounded-md"
                    style={n
                      // Plain opacity, not color-mix(): older iPhones (iOS < 16.2) draw no colour with it (break-it web 2 #7).
                      ? { background: 'var(--color-secondary)', opacity: Number((0.12 + (n / max) * 0.85).toFixed(2)) }
                      : { background: 'var(--color-surface-muted)' }}
                  >
                    <span className="sr-only">{n}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}
