import { useRef, useState, type KeyboardEvent } from 'react'
import { FOCUS_RING } from './states'

export interface Choice<T extends string> {
  value: T
  title: string
  description?: string
  /** A small status dot before the title. */
  dot?: 'green' | 'yellow' | 'neutral'
}

interface ChoiceGroupProps<T extends string> {
  label: string
  options: Choice<T>[]
  value: T
  onChange: (v: T) => void
  className?: string
  /** Cards as wide as the column (a dialog's field width) instead of 300 px. */
  wide?: boolean
  /** /components page. */
  demoHover?: T
  demoFocus?: T
}

const DOT = { green: 'bg-secondary', yellow: 'bg-accent', neutral: 'bg-ink-tertiary' }

/**
 * One of many, as cards (UI-03, board b-w-controls) — the status of a
 * listing. ↑ ↓ move between cards, Space (or a click) chooses. The chosen
 * card has a green border on soft green.
 */
export default function ChoiceGroup<T extends string>({ label, options, value, onChange, className = '', wide = false, demoHover, demoFocus }: ChoiceGroupProps<T>) {
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const chosen = options.findIndex((o) => o.value === value)
  // The card last reached with the arrows keeps the one tab stop, so Tab
  // comes back to it (roving tabindex). Not reset on blur: blur fires during
  // the arrow's own .focus() and would undo the move.
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  // New options: the remembered card may not exist any more; back to the chosen one.
  const [seenOptions, setSeenOptions] = useState(options)
  if (seenOptions !== options && options.map((o) => o.value).join('\u0000') !== seenOptions.map((o) => o.value).join('\u0000')) {
    setSeenOptions(options)
    setFocusIndex(null)
  }
  const tabStop = focusIndex ?? (chosen >= 0 ? chosen : 0)

  const onKey = (e: KeyboardEvent<HTMLDivElement>, i: number) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1
      const n = (i + step + options.length) % options.length
      setFocusIndex(n)
      refs.current[n]?.focus()
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      onChange(options[i]!.value)
    }
  }

  return (
    <div role="radiogroup" aria-label={label} className={`flex flex-col gap-2 ${className}`}>
      {options.map((o, i) => {
        const on = i === chosen
        return (
          <div
            key={o.value}
            ref={(el) => { refs.current[i] = el }}
            role="radio"
            aria-checked={on}
            tabIndex={i === tabStop ? 0 : -1}
            data-demo={o.value === demoHover ? 'hover' : o.value === demoFocus ? 'focus' : undefined}
            onClick={() => { setFocusIndex(i); onChange(o.value) }}
            onKeyDown={(e) => onKey(e, i)}
            className={`flex w-full ${wide ? '' : 'max-w-[300px]'} cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 transition-colors ${
              on
                ? 'bg-green-soft inset-ring-2 inset-ring-secondary'
                : 'bg-white inset-ring-1 inset-ring-border hover:bg-surface-muted hover:inset-ring-separator data-[demo=hover]:bg-surface-muted data-[demo=hover]:inset-ring-separator'
            } ${FOCUS_RING}`}
          >
            {o.dot && <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${DOT[o.dot]}`} />}
            <span className="min-w-0 flex-1">
              <span className="block font-sans text-base font-medium text-ink">{o.title}</span>
              {o.description && <span className="block text-[15px] leading-5 text-ink-secondary">{o.description}</span>}
            </span>
            <span
              aria-hidden="true"
              className={`size-6 shrink-0 rounded-full bg-white ${on ? 'inset-ring-[7px] inset-ring-secondary' : 'inset-ring-2 inset-ring-separator'}`}
            />
          </div>
        )
      })}
    </div>
  )
}
