// WEB-AN2 (ADR-102, boards w-s-an-3, m-w-s-an-4, m-w-s-an-5) — the three widgets
// Analítica → General keeps below its mosaic: the steps from shown to WhatsApp,
// the hour map and how they arrived. Real numbers only; 0 stays 0 (ADR-053).
import type { Block, Heat } from '../types'
import { funnelSteps } from '../selectors'
import type { Arrivals } from '../numbers'
import { arrivalSentence } from '../mosaic'
import { bestTimeText, DAY_SHORT, fmt, moreDataText, shortDay, slotText } from '../words'
import { WIDGET } from './Mosaic'

const LABEL = 'font-sans text-[13px] font-medium uppercase leading-snug tracking-[1px] text-ink-secondary'
const SENTENCE = 'mt-5 text-[17px] leading-snug text-ink'
const SERIF = 'font-serif font-normal leading-none text-ink [font-variant-numeric:lining-nums]'

/** Pale to dark, one per step (deck greens). */
const FUNNEL_COLORS = ['#B9D3C6', '#8DB5A2', '#5E8F78', '#3A6A55', '#2C5242']

/** «De las 6,200 veces que se mostraron, 31 tocaron WhatsApp para escribirte.» */
export function funnelSentence(t: Block['totals']): string | null {
  if (t.shown <= 0) return null
  if (t.whatsapp && t.whatsapp > 0) {
    return `De las ${fmt(t.shown)} veces que se mostraron, ${fmt(t.whatsapp)} ${t.whatsapp === 1 ? 'tocó' : 'tocaron'} WhatsApp para escribirte.`
  }
  if (t.seen <= 0) return null
  const saved = t.saved > 0 ? ` y ${fmt(t.saved)} ${t.saved === 1 ? 'terminó' : 'terminaron'} en Guardados` : ''
  return `De las ${fmt(t.shown)} veces que se mostraron, las abrieron ${fmt(t.seen)}${saved}.`
}

/** De verla a escribirte — each bar is its share of «Se mostraron» (square root, so small steps stay visible). */
export function FunnelWidget({ block, period, className = '' }: { block: Pick<Block, 'totals' | 'whatsappFrom'>; period: string; className?: string }) {
  const t = block.totals
  const steps = funnelSteps(t).map((s) => ({ ...s, label: s.key === 'shown' ? 'Se mostraron' : s.label.replace(/^La /, 'Las ') }))
  const top = Math.max(t.shown, 1)
  const sentence = funnelSentence(t)
  return (
    <section data-testid="analytics-funnel" className={`${WIDGET} ${className}`}>
      <h2 className={LABEL}>De verla a escribirte · estos {period} días</h2>
      <ol className="mt-5 space-y-3.5">
        {steps.map((s, i) => {
          const note = s.value === null
            ? moreDataText('whatsapp', { status: 'not-recorded' })
            : s.value === 0
              ? (s.key === 'whatsapp' && block.whatsappFrom ? `Contamos desde el ${shortDay(block.whatsappFrom)}` : 'Nadie todavía')
              : null
          const base = s.key === 'seen' ? t.shown : s.key === 'whatsapp' ? t.contacts : t.seen
          const pct = s.value && base ? Math.round((s.value / base) * 100) : null
          const percent = s.value && s.value > 0
            ? i === 0
              ? 'Cada vez que su tarjeta estuvo 1 segundo en pantalla'
              : pct === null
                ? null
                : s.key === 'seen' && pct > 100
                  ? 'Más veces de las que se mostraron: muchas llegan por un enlace'
                  : `${fmt(pct ?? 0)} % de ${s.key === 'whatsapp' ? 'quienes pidieron tu número' : s.key === 'seen' ? 'las veces que se mostraron' : 'las veces que las abrieron'}`
            : null
          return (
            <li key={s.key} data-step={s.key}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-sans text-[14.5px] text-ink">{s.label}</span>
                <span data-value="" className={`${SERIF} text-[22px]`}>{s.value === null ? '—' : fmt(s.value)}</span>
              </div>
              {s.value !== null && (
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#EEF3F0] sm:h-2.5" aria-hidden="true">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${s.value > 0 ? Math.min(100, Math.max(Math.sqrt(s.value / top) * 100, 3)) : 0}%`,
                      background: FUNNEL_COLORS[i],
                    }}
                  />
                </div>
              )}
              {note && <p className="mt-1.5 font-sans text-[12.5px] leading-snug text-[#5C5C5C]">{note}</p>}
              {percent && <p className={`mt-1.5 font-sans text-[12.5px] leading-snug text-[#5C5C5C] ${i === 0 ? '' : 'max-sm:hidden'}`}>
                {s.key === 'whatsapp' && block.whatsappFrom ? `Contamos desde el ${shortDay(block.whatsappFrom)} · ` : ''}{percent}
              </p>}
            </li>
          )
        })}
      </ol>
      {sentence && <p className={SENTENCE} data-testid="funnel-sentence">{sentence}</p>}
    </section>
  )
}

const KEY_STOPS = [0.1, 0.35, 0.6, 0.95]
const cellFill = (n: number, max: number) => (n ? `rgba(58, 106, 85, ${(0.1 + Math.sqrt(n / max) * 0.85).toFixed(2)})` : '#EEF3F0')

/** A qué hora las abren — 7 days × 12 two-hour slots, Lima time, with the «Menos → Más» key. */
export function HeatWidget({ heat, className = '' }: { heat: Extract<Heat, { status: 'ok' }>; className?: string }) {
  const max = Math.max(1, ...heat.cells)
  const rows = Array.from({ length: 7 }, (_, d) => heat.cells.slice(d * 12, d * 12 + 12))
  return (
    <section data-testid="analytics-heat" className={`${WIDGET} ${className}`}>
      <h2 className={LABEL}>A qué hora las abren</h2>
      <div role="table" aria-label="Veces que las abrieron, por día de la semana y hora" className="mt-5 grid gap-[3px]">
        <div role="row" className="grid grid-cols-[34px_repeat(12,minmax(0,1fr))] gap-[3px]">
          <span role="columnheader" aria-hidden="true" />
          {Array.from({ length: 12 }, (_, s) => (
            <span key={s} role="columnheader" className="whitespace-nowrap font-sans text-[12px] text-[#5C5C5C]">
              <span aria-hidden="true">{s % 3 === 0 ? `${s * 2} h` : ''}</span>
              <span className="sr-only">{slotText(s)}</span>
            </span>
          ))}
        </div>
        {rows.map((row, d) => (
          <div key={DAY_SHORT[d]} role="row" className="grid grid-cols-[34px_repeat(12,minmax(0,1fr))] items-center gap-[3px]">
            <span role="rowheader" className="font-sans text-[12.5px] text-[#5C5C5C]">{DAY_SHORT[d]}</span>
            {row.map((n, s) => (
              <span
                key={s}
                role="cell"
                title={`${DAY_SHORT[d]} ${slotText(s)}: ${n} ${n === 1 ? 'vez' : 'veces'}`}
                className="h-[19px] rounded-[6px] sm:h-10"
                style={{ background: cellFill(n, max) }}
              >
                <span className="sr-only">{n}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-1.5 font-sans text-[12.5px] text-[#5C5C5C]" aria-hidden="true">
        <span>Menos</span>
        <span className="size-3.5 rounded-[4px] bg-[#EEF3F0]" />
        {KEY_STOPS.map((a) => <span key={a} className="size-3.5 rounded-[4px]" style={{ background: `rgba(58, 106, 85, ${a})` }} />)}
        <span>Más</span>
      </div>
      <p className={SENTENCE}>Más interés {bestTimeText(heat.best)}: buen momento para compartir tu anuncio.</p>
    </section>
  )
}

const ARRIVAL_COLORS: Record<string, string> = {
  direct: '#3A6A55', shared: '#8DB5A2', facebook: '#2C5242', google: '#FFCD60', other: '#C9D6CF', unknown: '#E4E9E6',
  app: '#3A6A55', web: '#8DB5A2',
}
const ARRIVAL_DETAIL: Record<string, string> = {
  direct: 'El mapa, las listas y Guardados',
  unknown: 'Antes de que lo registráramos',
}

/** Cómo llegaron — one stacked bar, then a row each: dot, name, the number. */
export function ArrivalsWidget({ arrivals, period, className = '' }: { arrivals: Exclude<Arrivals, { kind: 'thin' }>; period: string; className?: string }) {
  const rows = arrivals.rows.filter((r) => r.value > 0 || r.key === 'direct' || r.key === 'shared' || r.key === 'other')
  const total = Math.max(1, arrivals.total)
  const sentence = arrivals.kind === 'rows' ? arrivalSentence(arrivals.rows, arrivals.total) : null
  return (
    <section data-testid="analytics-sources" className={`${WIDGET} ${className}`}>
      <h2 className={LABEL}>Cómo llegaron · estos {period} días</h2>
      <div className="mt-5 flex h-3.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {rows.filter((r) => r.value > 0).map((r) => (
          <div key={r.key} style={{ width: `${(r.value / total) * 100}%`, background: ARRIVAL_COLORS[r.key] }} />
        ))}
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-3">
        {rows.map((r) => {
          const detail = r.detail ?? ARRIVAL_DETAIL[r.key]
          return (
            <li key={r.key} className="flex min-w-0 items-start gap-2.5">
              <span aria-hidden="true" className="mt-[7px] size-2.5 shrink-0 rounded-[3px]" style={{ background: ARRIVAL_COLORS[r.key] }} />
              <div className="min-w-0 flex-1">
                <span data-label="" className="font-sans text-[14.5px] leading-snug text-ink">{r.label}</span>
                {detail && <p className="font-sans text-[12.5px] leading-snug text-[#5C5C5C]">{detail}</p>}
              </div>
              <span data-value="" className={`${SERIF} text-[20px]`}>{fmt(r.value)}</span>
            </li>
          )
        })}
      </ul>
      {sentence && <p className={SENTENCE}>{sentence}</p>}
    </section>
  )
}

