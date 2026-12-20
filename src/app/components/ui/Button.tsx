import { forwardRef, useId, useLayoutEffect, useRef, type ButtonHTMLAttributes, type MouseEvent } from 'react'
import { FOCUS_RING, InlineSpinner, useDelayedFlag, type DemoState } from './states'

/**
 * `primary` / `text` / `danger` are the site's original buttons and keep
 * their look for every current caller.
 *
 * `main` / `publish` / `outline` / `ghost` / `destructive` are the concept
 * buttons (UI-03, board b-w-buttons): main green (Enviar, Siguiente), orange
 * for PUBLICAR only, outline (Cancelar), text (Ahora no) and destructive
 * (Quitar, Eliminar).
 */
type LegacyVariant = 'primary' | 'text' | 'danger'
type ConceptVariant = 'main' | 'publish' | 'outline' | 'ghost' | 'destructive'
type ButtonVariant = LegacyVariant | ConceptVariant

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  isLoading?: boolean
  /** Concept variants: the 46 px small size. */
  size?: 'md' | 'sm'
  /** Concept variants: one line under a disabled button saying what is missing. */
  reason?: string
  /** /components page only: draw hover, keyboard focus or pressed. */
  demo?: DemoState
}

const legacyStyles: Record<LegacyVariant, { base: string; disabled: string }> = {
  primary: {
    base: 'h-12 rounded-full border-[1.5px] border-secondary px-6 text-base font-bold uppercase tracking-[1px] text-secondary hover:border-secondary-hover hover:text-secondary-hover focus-visible:ring-secondary',
    disabled: 'border-black/20 text-black/20',
  },
  text: {
    base: 'text-base font-normal normal-case text-secondary hover:text-secondary-hover focus-visible:ring-secondary',
    disabled: 'text-black/20',
  },
  danger: {
    base: 'h-12 rounded-full border-[1.5px] border-error px-6 text-base font-bold uppercase tracking-[1px] text-error hover:border-error-strong hover:text-error-strong focus-visible:ring-error',
    disabled: 'border-black/20 text-black/20',
  },
}

// Hover darkens one step; pressed one more (board b-w-buttons). Each class is
// written out in full so Tailwind finds it; `data-[demo=…]` mirrors it for the
// /components page.
const conceptStyles: Record<ConceptVariant, string> = {
  main:
    'bg-secondary text-white hover:bg-green-d data-[demo=hover]:bg-green-d active:bg-[color-mix(in_srgb,var(--color-green-d)_76%,var(--color-ink))] data-[demo=pressed]:bg-[color-mix(in_srgb,var(--color-green-d)_76%,var(--color-ink))]',
  publish:
    'bg-primary text-white hover:bg-[color-mix(in_srgb,var(--color-primary)_82%,var(--color-ink))] data-[demo=hover]:bg-[color-mix(in_srgb,var(--color-primary)_82%,var(--color-ink))] active:bg-[color-mix(in_srgb,var(--color-primary)_68%,var(--color-ink))] data-[demo=pressed]:bg-[color-mix(in_srgb,var(--color-primary)_68%,var(--color-ink))]',
  outline:
    'bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft data-[demo=hover]:bg-green-soft active:bg-green-soft2 data-[demo=pressed]:bg-green-soft2',
  ghost:
    'bg-transparent text-secondary hover:bg-green-soft data-[demo=hover]:bg-green-soft active:bg-green-soft2 data-[demo=pressed]:bg-green-soft2',
  destructive:
    'bg-white text-error-strong inset-ring-[1.5px] inset-ring-error hover:bg-red-soft data-[demo=hover]:bg-red-soft active:bg-[color-mix(in_srgb,var(--color-red-soft)_70%,var(--color-error))] data-[demo=pressed]:bg-[color-mix(in_srgb,var(--color-red-soft)_70%,var(--color-error))]',
}

const CONCEPT_BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-sans font-bold uppercase tracking-[1px] whitespace-nowrap select-none cursor-pointer transition-colors duration-150 active:scale-[0.98] data-[demo=pressed]:scale-[0.98]'

/**
 * The concept button's look for something that is not a <button> (a router link on the landing page):
 * the same colours, hover and press as the real Button, without its size. The caller sets the height.
 */
export const conceptButtonLook = (variant: ConceptVariant): string => `${CONCEPT_BASE} ${FOCUS_RING} ${conceptStyles[variant]}`

const isConcept = (v: ButtonVariant): v is ConceptVariant => !(v in legacyStyles)

// Classes that place or size the button in its parent. A concept button sits
// in a wrapper (for the reason line), so these go on the wrapper and the
// button fills it.
const OUTER = /^(?:[a-z0-9-]+:)*!?(?:w-|min-w-|max-w-|flex-1$|flex-auto$|flex-none$|grow|shrink|basis-|self-|justify-self-|order-|col-|row-|m[trblxy]?-|-m[trblxy]?-)/

function splitOuter(className: string): { outer: string; inner: string } {
  const outer: string[] = []
  const inner: string[] = []
  for (const c of className.split(/\s+/).filter(Boolean)) (OUTER.test(c) ? outer : inner).push(c)
  return { outer: outer.join(' '), inner: inner.join(' ') }
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      isLoading = false,
      size = 'md',
      reason,
      demo,
      disabled,
      className = '',
      children,
      onClick,
      ...props
    },
    ref
  ) => {
    const reasonId = useId()
    const showSpinner = useDelayedFlag(isLoading && isConcept(variant))
    const own = useRef<HTMLButtonElement | null>(null)
    const restWidth = useRef<number | null>(null)
    // The width without the spinner, so the spinner never widens the button.
    useLayoutEffect(() => {
      if (!showSpinner && own.current) restWidth.current = own.current.getBoundingClientRect().width || null
    })
    const setRef = (el: HTMLButtonElement | null) => {
      own.current = el
      if (typeof ref === 'function') ref(el)
      else if (ref) ref.current = el
    }

    if (!isConcept(variant)) {
      const isDisabled = disabled || isLoading
      const styles = legacyStyles[variant]
      return (
        <button
          ref={ref}
          disabled={isDisabled}
          onClick={onClick}
          className={`inline-flex items-center justify-center gap-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none active:scale-[0.97] ${isDisabled ? styles.disabled : styles.base} ${className}`}
          {...props}
        >
          {isLoading && (
            <>
              <svg
                className="h-4 w-4 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span>CARGANDO...</span>
            </>
          )}
          {!isLoading && children}
        </button>
      )
    }

    // Concept buttons. Loading and disabled are NOT native-disabled: a disabled button drops
    // keyboard focus. It stays focusable, says it is busy, and ignores clicks.
    const sizing =
      size === 'sm' ? 'h-[46px] px-[18px] text-button-sm' : 'h-[52px] px-[22px] text-button'
    const pad = variant === 'ghost' ? (size === 'sm' ? 'px-2' : 'px-3') : ''
    const look = disabled
      ? variant === 'ghost'
        ? 'bg-transparent text-ink-tertiary cursor-not-allowed'
        : 'bg-surface-strong text-ink-tertiary cursor-not-allowed'
      : conceptStyles[variant]
    const describedBy = [props['aria-describedby'], disabled && reason ? reasonId : null]
      .filter(Boolean)
      .join(' ') || undefined
    const { outer, inner } = splitOuter(className)
    const lockWidth = showSpinner && restWidth.current !== null && props.style?.width === undefined
    const style = lockWidth ? { ...props.style, width: restWidth.current!, minWidth: 0 } : props.style

    const button = (
      <button
        ref={setRef}
        // Never a form submit unless the caller says type="submit".
        type="button"
        data-variant={variant}
        data-demo={disabled ? undefined : demo}
        aria-busy={isLoading ? 'true' : undefined}
        // Disabled is aria-disabled, not native: the button stays focusable,
        // so its reason line is read out; clicks (and a form submit) are blocked.
        aria-disabled={isLoading || disabled ? 'true' : undefined}
        onClick={(e: MouseEvent<HTMLButtonElement>) => {
          if (isLoading || disabled) {
            e.preventDefault()
            return
          }
          onClick?.(e)
        }}
        className={`${CONCEPT_BASE} ${sizing} ${pad} ${FOCUS_RING} ${look} ${outer ? 'w-full' : ''} ${inner}`}
        {...props}
        style={style}
        aria-describedby={describedBy}
      >
        {showSpinner && <InlineSpinner size={size === 'sm' ? 16 : 18} />}
        {children}
      </button>
    )

    // Always the same wrapper, so turning disabled with a reason never
    // remounts the button or changes its width.
    return (
      <span data-button-wrap="" className={`inline-flex flex-col items-center ${outer}`}>
        {button}
        {disabled && reason && (
          <span id={reasonId} className="mt-2 text-center font-sans text-[15px] leading-5 text-ink-secondary">
            {reason}
          </span>
        )}
      </span>
    )
  }
)

Button.displayName = 'Button'
export default Button
