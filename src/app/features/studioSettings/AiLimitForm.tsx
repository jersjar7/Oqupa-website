import { useId } from 'react'
import { Info, Minus, Plus } from 'lucide-react'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'
import { FOCUS_RING } from '@/app/components/ui/states'
import { AI_LIMIT_MAX, AI_LIMIT_PRESETS, AI_LIMIT_STEP, AI_LIMIT_WORDS as W } from './studioSettingsWords'

/** Whatever was typed, as a limit the server accepts: whole credits from 0 to the maximum. */
export function clampLimit(raw: string | number): number {
  const n = typeof raw === 'number' ? raw : Number.parseInt(raw.replace(/\D/g, ''), 10)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.min(n, AI_LIMIT_MAX)
}

const ROUND = `inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-light hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`

/**
 * The drawn limit chooser (w-ea-conectar-limite): − and + around a number, the quick choices «0 · no gastar», 30, 60, 120,
 * and what 0 means. Used by the connector step and by the limit card in Conexiones de IA. A controlled form: the caller saves.
 */
export default function AiLimitForm({ value, onChange, disabled = false, showFine = true }: {
  value: number
  onChange: (n: number) => void
  disabled?: boolean
  /** The small print about what the limit is; the card in Conexiones has its own line for it. */
  showFine?: boolean
}) {
  const id = useId()
  return (
    <div>
      <div className="flex items-center gap-2 sm:gap-3">
        <button type="button" aria-label={W.less} className={ROUND} disabled={disabled || value <= 0} onClick={() => onChange(clampLimit(value - AI_LIMIT_STEP))}>
          <Minus aria-hidden="true" className="h-5 w-5" />
        </button>
        <input
          id={id}
          aria-label={W.amountLabel}
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={String(value)}
          onChange={(e) => onChange(clampLimit(e.target.value))}
          className={`h-14 w-[88px] min-w-0 sm:w-[104px] rounded-xl border border-separator bg-white text-center font-serif text-[28px] font-normal text-secondary ${FOCUS_RING}`}
        />
        <button type="button" aria-label={W.more} className={ROUND} disabled={disabled || value >= AI_LIMIT_MAX} onClick={() => onChange(clampLimit(value + AI_LIMIT_STEP))}>
          <Plus aria-hidden="true" className="h-5 w-5" />
        </button>
        <label htmlFor={id} className="whitespace-nowrap font-sans text-base font-medium text-ink">{W.unit}</label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Montos">
        {[0, ...AI_LIMIT_PRESETS].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            disabled={disabled}
            onClick={() => onChange(n)}
            className={`${CHIP} ${FOCUS_RING} ${value === n ? CHIP_ON : CHIP_IDLE}`}
          >
            {n === 0 ? W.zero : n}
          </button>
        ))}
      </div>
      {value === 0 && (
        <p className="mt-4 flex items-start gap-3 rounded-xl bg-green-soft px-4 py-3 font-sans text-[15px] leading-[21px] text-ink">
          <Info aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-green-d" />
          <span>{W.zeroInfo}</span>
        </p>
      )}
      {showFine && <p className="mt-4 font-sans text-sm leading-5 text-ink-secondary">{W.fine}</p>}
    </div>
  )
}
