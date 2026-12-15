import { useRef, type KeyboardEvent } from 'react'
import { FOCUS_RING } from './states'

interface Option<T extends string> {
  value: T
  label: string
}

interface SegmentedControlProps<T extends string> {
  label: string
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
  className?: string
  /** /components page: an option drawn hovered / keyboard-focused. */
  demoHover?: T
  demoFocus?: T
}

/**
 * The period switch in Números (UI-03, board b-w-chips-seg). A radio group:
 * ← → move the choice, only the chosen option is in the Tab order. The white
 * thumb slides to the new choice in 200 ms; the numbers below swap in place.
 */
export default function SegmentedControl<T extends string>({
  label, options, value, onChange, className = 'w-[300px] max-w-full', demoHover, demoFocus,
}: SegmentedControlProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  // A value no option has (nothing chosen yet, as in Soy asesor) shows no
  // thumb and no option chosen; the first option takes the Tab stop.
  const found = options.findIndex((o) => o.value === value)
  const index = Math.max(0, found)

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (i + step + options.length) % options.length
    onChange(options[n]!.value)
    refs.current[n]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={`relative flex rounded-full bg-surface-muted p-1 ${className}`}>
      {found >= 0 && <span
        data-thumb=""
        aria-hidden="true"
        className="absolute bottom-1 left-1 top-1 rounded-full bg-white shadow-[0_1px_3px_color-mix(in_srgb,var(--color-ink)_12%,transparent)] transition-transform duration-200 ease-out"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />}
      {options.map((o, i) => {
        const on = i === found
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={i === index ? 0 : -1}
            data-demo={o.value === demoHover ? 'hover' : o.value === demoFocus ? 'focus' : undefined}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={`relative z-10 h-10 flex-1 cursor-pointer whitespace-nowrap rounded-full font-sans text-[15px] font-medium transition-colors ${
              on ? 'text-ink' : 'text-ink-secondary hover:bg-white/55 hover:text-ink data-[demo=hover]:bg-white/55 data-[demo=hover]:text-ink'
            } ${FOCUS_RING}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
