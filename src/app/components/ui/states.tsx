import { useEffect, useState } from 'react'

/**
 * Shared state rules for the UI-03 component library (concept boards b-w-*).
 *
 * `DemoState` forces a hover / keyboard-focus / pressed look through a
 * `data-demo` attribute, so the staging-only /components page can draw every
 * state side by side. Real use never sets it; the real :hover,
 * :focus-visible and :active rules carry the same classes.
 */
export type DemoState = 'hover' | 'focus' | 'pressed'

/**
 * Keyboard focus: a 2 px green ring with a 3 px white gap, only when the
 * person is using the keyboard (:focus-visible) — never on mouse clicks.
 */
export const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-3 focus-visible:ring-offset-white data-[demo=focus]:ring-2 data-[demo=focus]:ring-secondary data-[demo=focus]:ring-offset-3 data-[demo=focus]:ring-offset-white'

/** Focus for a field: the 2 px green border (drawn inside, so nothing moves). */
export const FIELD_FOCUS =
  'focus-within:inset-ring-2 focus-within:inset-ring-secondary data-[demo=focus]:inset-ring-2 data-[demo=focus]:inset-ring-secondary'

/** How long work must take before a spinner or grey shapes appear. */
export const SHOW_LOADING_AFTER_MS = 300

/**
 * True once `on` has stayed true for `ms`. Loading indicators use it so a
 * quick load never flashes a spinner (boards b-w-buttons, b-w-search,
 * b-w-empty-loading: "after 300 ms").
 */
export function useDelayedFlag(on: boolean, ms = SHOW_LOADING_AFTER_MS): boolean {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!on) {
      setShown(false)
      return
    }
    const t = setTimeout(() => setShown(true), ms)
    return () => clearTimeout(t)
  }, [on, ms])
  return on && shown
}

/** The small spinner drawn before a label (stroke follows the text colour). */
export function InlineSpinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      data-spinner=""
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 animate-spin ${className}`}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".28" strokeWidth="2.6" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}
