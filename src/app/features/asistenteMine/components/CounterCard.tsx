// ASI-12 — «Llevas N de 950 mensajes este mes» (board b-ai-capw): green
// under 700, yellow from 700, an orange bar from 900, grey and paused at 950.
// Only her messages to buyers count. While he has paused her himself, the
// count only (no month warning), as the app's Hoy.
import { COPY, CAP, capPausedLine, counterLeft, levelOf, type Level, type Usage } from '../mineWords'

const BAR: Record<Level, string> = {
  normal: 'bg-secondary',
  warn700: 'bg-accent',
  warn900: 'bg-primary',
  paused: 'bg-separator',
}

export default function CounterCard({ usage, quiet }: { usage: Usage | null; quiet: boolean }) {
  if (!usage) {
    return (
      <section data-testid="asistente-counter" data-level="unknown" aria-label={COPY.counterTitle} className="rounded-card bg-white p-5 shadow-card">
        <h2 className="font-sans text-base font-medium text-ink">{COPY.counterTitle}</h2>
        <p className="mt-2 font-sans text-[15px] leading-5 text-ink-secondary">{COPY.counterFailed}</p>
      </section>
    )
  }
  const level: Level = quiet ? 'normal' : levelOf(usage)
  const warn = level === 'warn700' || level === 'warn900'
  const pct = Math.min(100, Math.round((usage.count / CAP) * 100))
  const left = quiet ? null : counterLeft(usage)
  return (
    <section
      data-testid="asistente-counter"
      data-level={level}
      aria-label={COPY.counterTitle}
      className={`rounded-card p-5 ${warn ? 'bg-yellow-soft' : 'bg-white shadow-card'}`}
    >
      <h2 className="font-sans text-base font-medium text-ink">{level === 'paused' ? COPY.capPausedTitle : COPY.counterTitle}</h2>
      <p className="mt-2 font-sans text-base leading-[22px] text-ink">
        {COPY.counterBefore}<b className="font-medium">{usage.count}</b>{COPY.counterAfter}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={CAP}
        aria-valuenow={usage.count}
        aria-label={COPY.counterTitle}
        className={`mt-2.5 h-[9px] overflow-hidden rounded-full ${level === 'normal' || level === 'paused' ? 'bg-surface-muted' : 'bg-white'}`}
      >
        <i className={`block h-full rounded-full ${BAR[level]}`} style={{ width: `${pct}%` }} />
      </div>
      {left && <p className="mt-2 font-sans text-[15px] leading-5 text-ink">{left}</p>}
      {level === 'paused' && <p className="mt-2 font-sans text-[15px] leading-5 text-ink">{capPausedLine(usage)}</p>}
      {usage.test && <p className="mt-2 font-sans text-[13px] font-medium uppercase tracking-[0.6px] text-ink-secondary">{COPY.counterTest}</p>}
    </section>
  )
}
