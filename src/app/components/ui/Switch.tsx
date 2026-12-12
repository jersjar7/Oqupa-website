import { useEffect, useId, useRef, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { FOCUS_RING, type DemoState } from './states'

/** The failed line stays as long as the matching toast (TOAST_MS). */
export const FAILED_LINE_MS = 4000

interface SwitchProps {
  label: string
  /** The saved value. */
  checked: boolean
  /**
   * Save it. Switches act at once (no Guardar button): the thumb moves now;
   * if the returned promise fails it slides back and says so.
   */
  onChange: (next: boolean) => void | Promise<void>
  /** Called on a failed save — the page also shows the "No se pudo guardar" toast. */
  onError?: (e: unknown) => void
  /** Muted, with this line underneath ("Solo administradores"). */
  disabledReason?: string
  /** Draw only the switch; the label is for screen readers. */
  hideLabel?: boolean
  demo?: Extract<DemoState, 'hover' | 'focus'>
  /** /components page: draw the failed state. */
  demoFailed?: boolean
}

/**
 * A setting that saves by itself (UI-03, board b-w-controls). The whole row
 * is the button, so the words are part of the click area and Space toggles a
 * focused switch. The thumb slides in 150 ms.
 */
export default function Switch({ label, checked, onChange, onError, disabledReason, hideLabel = false, demo, demoFailed = false }: SwitchProps) {
  const id = useId()
  const [optimistic, setOptimistic] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(demoFailed)
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  useEffect(() => { setOptimistic(null) }, [checked])
  // "No se pudo guardar" leaves with the toast that says the same.
  useEffect(() => {
    if (!failed || demoFailed) return
    const t = setTimeout(() => setFailed(false), FAILED_LINE_MS)
    return () => clearTimeout(t)
  }, [failed, demoFailed])
  const on = optimistic ?? checked
  const disabled = !!disabledReason

  const toggle = async () => {
    // One save at a time: a second click while the first is saving is ignored.
    if (pendingRef.current) return
    const next = !on
    setFailed(false)
    setOptimistic(next)
    const result = onChange(next)
    if (!(result instanceof Promise)) return
    pendingRef.current = true
    setPending(true)
    try {
      await result
    } catch (e) {
      setOptimistic(null)
      setFailed(true)
      onError?.(e)
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  const describedBy = disabledReason ? `${id}-why` : failed ? `${id}-err` : undefined
  const track = `relative inline-block h-8 w-[52px] shrink-0 rounded-full transition-colors duration-150 ${
    disabled ? 'bg-surface-strong' : on ? 'bg-secondary' : 'bg-ink-tertiary group-hover:bg-ink-secondary group-data-[demo=hover]:bg-ink-secondary'
  }`

  return (
    <div className={`inline-flex max-w-full flex-col ${hideLabel ? 'items-center' : 'items-start'} gap-2`}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={hideLabel ? label : undefined}
        aria-describedby={describedBy}
        aria-busy={pending ? 'true' : undefined}
        // Not native disabled: it stays focusable, so the reason is read out.
        aria-disabled={disabled ? 'true' : undefined}
        data-demo={disabled ? undefined : demo}
        onClick={() => { if (!disabled) void toggle() }}
        className={`group inline-flex max-w-full cursor-pointer items-center gap-2.5 rounded-[12px] text-left aria-disabled:cursor-not-allowed ${
          hideLabel ? 'rounded-full' : 'px-2.5 py-2 hover:bg-surface-muted data-[demo=hover]:bg-surface-muted aria-disabled:hover:bg-transparent'
        } ${FOCUS_RING}`}
      >
        <span className={track} aria-hidden="true">
          <span
            data-thumb=""
            className={`absolute left-[3px] top-[3px] size-[26px] rounded-full bg-white shadow-[0_1px_3px_color-mix(in_srgb,var(--color-ink)_25%,transparent)] transition-transform duration-150 ${on ? 'translate-x-5' : 'translate-x-0'}`}
          />
        </span>
        {!hideLabel && (
          <span className={`min-w-0 font-sans text-base ${disabled ? 'text-ink-tertiary' : 'text-ink'}`}>{label}</span>
        )}
      </button>
      {disabledReason && (
        <span id={`${id}-why`} className={`text-[15px] leading-5 text-ink-secondary ${hideLabel ? 'text-center' : 'pl-[72px]'}`}>
          {disabledReason}
        </span>
      )}
      {failed && !disabledReason && (
        <span id={`${id}-err`} role="alert" className={`flex items-center gap-1.5 text-[15px] leading-5 text-error-strong ${hideLabel ? '' : 'pl-2.5'}`}>
          <AlertCircle aria-hidden="true" className="h-[17px] w-[17px] text-error" />No se pudo guardar
        </span>
      )}
    </div>
  )
}
