import { useId } from 'react'
import { Check, Minus } from 'lucide-react'
import { FOCUS_RING, type DemoState } from './states'

interface CheckboxProps {
  label: string
  /** 'mixed': some of a group ("Todas" with some ticked). */
  checked: boolean | 'mixed'
  onChange: (next: boolean) => void
  disabledReason?: string
  hideLabel?: boolean
  demo?: Extract<DemoState, 'hover' | 'focus'>
}

/**
 * A tick in a list where several can be chosen (UI-03, board b-w-controls).
 * The label is part of the click area; Space toggles. "Todas" with some
 * ticked shows a dash and ticks all on click.
 */
export default function Checkbox({ label, checked, onChange, disabledReason, hideLabel = false, demo }: CheckboxProps) {
  const id = useId()
  const disabled = !!disabledReason
  const on = checked === true || checked === 'mixed'
  const box = `inline-flex size-6 shrink-0 items-center justify-center rounded-[7px] transition-colors ${
    disabled
      ? 'bg-surface-muted inset-ring-2 inset-ring-surface-strong'
      : on
        ? 'bg-secondary text-white'
        : 'bg-white inset-ring-2 inset-ring-separator group-hover:inset-ring-secondary group-data-[demo=hover]:inset-ring-secondary'
  }`
  return (
    <span className={`inline-flex flex-col gap-1.5 ${hideLabel ? 'items-center' : 'items-start'}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={hideLabel ? label : undefined}
        aria-describedby={disabledReason ? `${id}-why` : undefined}
        // Not native disabled: it stays focusable, so the reason is read out.
        aria-disabled={disabled ? 'true' : undefined}
        data-demo={disabled ? undefined : demo}
        onClick={() => { if (!disabled) onChange(checked !== true) }}
        className={`group inline-flex cursor-pointer items-center gap-2.5 rounded-[9px] text-left aria-disabled:cursor-not-allowed ${hideLabel ? '' : 'px-1 py-1'} ${FOCUS_RING}`}
      >
        <span aria-hidden="true" className={box}>
          {checked === 'mixed' ? <Minus className="h-4 w-4" strokeWidth={3} /> : checked ? <Check className="h-4 w-4" strokeWidth={3} /> : null}
        </span>
        {!hideLabel && <span className={`font-sans text-base ${disabled ? 'text-ink-tertiary' : 'text-ink'}`}>{label}</span>}
      </button>
      {disabledReason && <span id={`${id}-why`} className="text-[15px] leading-5 text-ink-secondary">{disabledReason}</span>}
    </span>
  )
}
