import { forwardRef, useId, useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { AlertCircle, Lock } from 'lucide-react'
import { FIELD_FOCUS, type DemoState } from './states'

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label: string
  /** Returns the error to show for the current text, or null. */
  validate?: (value: string) => string | null
  /** Show errors now, touched or not — the form's Siguiente was pressed. */
  showErrors?: boolean
  /** Bump on every Siguiente / submit: shows the error again even while typing. */
  submitCount?: number
  /** An error from outside (the server, the form). Shown at once. */
  error?: string | null
  /** One line of help under the field; for read-only/disabled, why. */
  hint?: string
  /** Something unusual: amber border and an ink line. Warns, never blocks. */
  warning?: string | null
  /** Before the text: "US$", "+51". */
  prefix?: ReactNode
  /** After the text: "m²". */
  suffix?: ReactNode
  /** /components page only. */
  demo?: Extract<DemoState, 'hover' | 'focus'>
  /** VAR-08 (m-w-phone1): the page draws the field with no label above it; screen readers still read it. */
  labelHidden?: boolean
  /** Width of the whole field; full width by default. */
  fieldClassName?: string
}

/**
 * A text field (UI-03, board b-w-inputs). Label above, help or error below.
 *
 * Errors appear when the person leaves the field or the form asks
 * (`showErrors`), never while still typing, and clear on the next valid key.
 * Hover darkens the border; focus is a 2 px green border. Read-only and
 * disabled fields are muted with no border and say why in `hint`.
 */
const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  {
    label, labelHidden = false, validate, showErrors = false, submitCount = 0, error, hint, warning, prefix, suffix, demo,
    fieldClassName = '', id, value, defaultValue, onChange, onBlur, readOnly, disabled,
    className = '', ...props
  },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  const [inner, setInner] = useState(String(defaultValue ?? ''))
  const [touched, setTouched] = useState(false)
  // Typing since the field took focus: its own check waits until it is left.
  // Only a change while the box has focus counts (autofill does not), and a
  // new Siguiente (showErrors turning on, or another submit) ends it, since
  // Enter submits without leaving the box.
  const [editing, setEditing] = useState(false)
  const [seenSubmit, setSeenSubmit] = useState({ showErrors, submitCount })
  if (seenSubmit.showErrors !== showErrors || seenSubmit.submitCount !== submitCount) {
    setSeenSubmit({ showErrors, submitCount })
    if (editing && ((showErrors && !seenSubmit.showErrors) || submitCount !== seenSubmit.submitCount)) setEditing(false)
  }
  const text = value !== undefined ? String(value ?? '') : inner

  const validation = validate ? validate(text) : null
  const shownError = error || ((touched || showErrors) && !editing && validation) || null
  const muted = readOnly || disabled

  const errorId = `${inputId}-error`
  const hintId = `${inputId}-hint`
  const describedBy = [props['aria-describedby'], shownError ? errorId : null, !shownError && (warning || hint) ? hintId : null]
    .filter(Boolean)
    .join(' ') || undefined

  const ring = shownError
    ? 'inset-ring-2 inset-ring-error'
    : warning
      ? 'inset-ring-2 inset-ring-boost'
      : muted
        ? ''
        : `inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary data-[demo=hover]:inset-ring-ink-tertiary ${FIELD_FOCUS}`

  return (
    <div className={`flex w-full flex-col gap-1.5 ${fieldClassName}`}>
      <label htmlFor={inputId} className={labelHidden ? 'sr-only' : 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'}>
        {label}
      </label>
      <div
        data-field-box=""
        data-demo={muted ? undefined : demo}
        className={`flex h-[52px] items-center gap-2.5 rounded-chip px-3.5 transition-shadow duration-150 ${
          muted ? 'bg-surface-muted' : 'bg-white'
        } ${ring}`}
      >
        {prefix != null && (
          <span className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-base text-ink-secondary">{prefix}</span>
        )}
        <input
          ref={ref}
          id={inputId}
          value={value !== undefined ? value : inner}
          readOnly={readOnly}
          disabled={disabled}
          aria-invalid={shownError ? 'true' : undefined}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            if (value === undefined) setInner(e.target.value)
            if (e.target.ownerDocument.activeElement === e.target) setEditing(true)
            onChange?.(e)
          }}
          onBlur={(e: FocusEvent<HTMLInputElement>) => {
            setTouched(true)
            setEditing(false)
            onBlur?.(e)
          }}
          className={`h-full min-w-0 flex-1 truncate bg-transparent font-sans text-base outline-none placeholder:text-ink-tertiary ${
            disabled ? 'text-ink-tertiary' : 'text-ink'
          } ${className}`}
          {...props}
          aria-describedby={describedBy}
        />
        {suffix != null && <span className="shrink-0 whitespace-nowrap text-base text-ink-secondary">{suffix}</span>}
        {readOnly && <Lock aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-tertiary" />}
      </div>
      {shownError ? (
        <p id={errorId} className="flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
          <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
          <span>{shownError}</span>
        </p>
      ) : warning ? (
        <p id={hintId} className="font-sans text-[14px] leading-[19px] text-ink">{warning}</p>
      ) : hint ? (
        <p id={hintId} className="font-sans text-[14px] leading-[19px] text-ink-secondary">{hint}</p>
      ) : null}
    </div>
  )
})

export default TextField
