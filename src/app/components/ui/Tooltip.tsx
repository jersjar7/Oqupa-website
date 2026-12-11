import { useId, useState, type ReactNode } from 'react'
import { Info } from 'lucide-react'
import { FOCUS_RING } from './states'

interface TooltipProps {
  text: string
  /** What the tip explains ("Se mostró"); an ⓘ is drawn after it. */
  children: ReactNode
  /** /components page: drawn open. */
  defaultOpen?: boolean
}

/**
 * The ink tip behind an ⓘ (UI-03, board b-w-chart). Shows on hover and on
 * keyboard focus, never on a timer; Esc hides it.
 */
export default function Tooltip({ text, children, defaultOpen = false }: TooltipProps) {
  const id = useId()
  const [open, setOpen] = useState(defaultOpen)
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}
        className={`inline-flex cursor-help items-center gap-1.5 rounded font-sans text-base text-ink ${FOCUS_RING}`}
      >
        {children}
        <Info aria-hidden="true" className="h-[17px] w-[17px] text-ink-secondary" strokeWidth={2} />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[min(300px,calc(100vw-32px))] -translate-x-1/2 rounded-[10px] bg-ink px-3 py-2 text-center text-[15px] leading-5 text-white [text-wrap:balance]"
        >
          {text}
        </span>
      )}
    </span>
  )
}
