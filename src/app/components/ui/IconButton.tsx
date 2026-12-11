import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { FOCUS_RING, type DemoState } from './states'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Always named: an icon alone says nothing to a screen reader. */
  label: string
  icon: ReactNode
  /** Something new: a dot, never a number. */
  hasNew?: boolean
  demo?: DemoState
}

/**
 * A 48 px round icon button — the bell in the top bar (UI-03, board
 * b-w-icon-nav). Hover is a soft fill, pressed a stronger one, keyboard focus
 * the green ring.
 */
const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, hasNew = false, demo, className = '', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={hasNew ? `${label}, hay novedades` : label}
      data-demo={demo}
      className={`relative inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition-colors hover:bg-surface-muted data-[demo=hover]:bg-surface-muted active:bg-surface-strong data-[demo=pressed]:bg-surface-strong ${FOCUS_RING} ${className}`}
      {...props}
    >
      <span aria-hidden="true" className="flex *:size-[22px]">{icon}</span>
      {hasNew && (
        <span data-dot="" aria-hidden="true" className="absolute right-[9px] top-[9px] size-3 rounded-full border-2 border-white bg-secondary" />
      )}
    </button>
  )
})

export default IconButton
