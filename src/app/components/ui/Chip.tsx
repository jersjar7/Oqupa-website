import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react'
import { FOCUS_RING, type DemoState } from './states'

/** The chip's look, for a chip that opens something else (DISC-02's Tipo, Precio…). */
export const CHIP =
  'inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 font-sans text-[15px] font-medium leading-none transition-colors'
export const CHIP_IDLE =
  'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted data-[demo=hover]:bg-surface-muted'
export const CHIP_ON = 'bg-secondary text-white'

interface FilterChipProps {
  selected: boolean
  onToggle: () => void
  children: ReactNode
  /** Nothing to find with it here: muted, and this line says why. */
  unavailableReason?: string
  demo?: Extract<DemoState, 'hover' | 'focus'>
  /** VAR-60 (m-w-props): the phone's selected chip is green without the check. */
  noCheck?: boolean
}

/**
 * A quick filter over the map (UI-03, board b-w-chips-seg). Toggles on click;
 * selected is green with a check.
 */
export function FilterChip({ selected, onToggle, children, unavailableReason, demo, noCheck = false }: FilterChipProps) {
  const reasonId = useId()
  const chip = (
    <button
      type="button"
      aria-pressed={selected}
      // Not native disabled: it stays focusable, so the reason is read out.
      aria-disabled={unavailableReason ? 'true' : undefined}
      aria-describedby={unavailableReason ? reasonId : undefined}
      data-demo={unavailableReason ? undefined : demo}
      onClick={() => { if (!unavailableReason) onToggle() }}
      className={`${CHIP} ${FOCUS_RING} ${
        unavailableReason ? 'cursor-not-allowed bg-surface-muted text-ink-tertiary' : selected ? CHIP_ON : CHIP_IDLE
      }`}
    >
      {selected && !unavailableReason && !noCheck && <Check aria-hidden="true" className="h-4 w-4" strokeWidth={2.4} />}
      {children}
    </button>
  )
  if (!unavailableReason) return chip
  return (
    <span className="inline-flex flex-col items-center gap-1.5">
      {chip}
      <span id={reasonId} className="text-[15px] leading-5 text-ink-secondary">{unavailableReason}</span>
    </span>
  )
}

interface MenuChipProps {
  label: string
  /** What the filter holds once applied ("US$ 80k – 150k"); null = not applied. */
  valueLabel?: string | null
  /** The panel's content; call `close()` after applying. */
  renderPanel: (close: () => void) => ReactNode
  defaultOpen?: boolean
  /** Draw the panel in the flow (the /components page). */
  inline?: boolean
}

/**
 * A chip that opens a panel under it (Precio, Más filtros). The panel applies
 * with its own Aplicar; then the chip shows the value it holds. Esc or a
 * click outside closes without applying.
 */
export function MenuChip({ label, valueLabel = null, renderPanel, defaultOpen = false, inline = false }: MenuChipProps) {
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()
  const chipRef = useRef<HTMLButtonElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const userOpened = useRef(false)

  useEffect(() => {
    if (!open) return
    if (userOpened.current) {
      userOpened.current = false
      panelRef.current?.querySelector<HTMLElement>('input, button, [tabindex]:not([tabindex="-1"])')?.focus()
    }
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const close = () => {
    setOpen(false)
    chipRef.current?.focus()
  }
  const applied = valueLabel != null && valueLabel !== ''

  return (
    <div
      ref={wrapRef}
      // Tab (or anything) moving focus out of the chip and its panel — from
      // either — closes it without applying, as the menus do.
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null
        if (open && to && !wrapRef.current?.contains(to)) setOpen(false)
      }}
      className="relative inline-flex flex-col items-start"
    >
      <button
        ref={chipRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={applied ? `${label}: ${valueLabel}` : label}
        onClick={() => { if (!open) userOpened.current = true; setOpen(!open) }}
        className={`${CHIP} ${FOCUS_RING} ${
          applied ? CHIP_ON : open ? 'bg-white text-ink inset-ring-2 inset-ring-secondary' : CHIP_IDLE
        }`}
      >
        {applied ? valueLabel : label}
        {open ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={label}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }}
          className={`${inline ? 'relative' : 'absolute left-0 top-full z-50'} mt-2 w-[236px] rounded-[16px] bg-white p-3.5 shadow-float inset-ring-1 inset-ring-border`}
        >
          {renderPanel(close)}
        </div>
      )}
    </div>
  )
}

interface TagChipProps {
  children: string
  onRemove: () => void
  demo?: Extract<DemoState, 'hover'>
}

/** A filter that is on ("Castilla", "Nuevas esta semana"): × removes it, no confirm. */
export function TagChip({ children, onRemove, demo }: TagChipProps) {
  return (
    <span className="inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-full bg-green-soft pl-3.5 pr-1.5 font-sans text-[15px] font-medium text-green-d">
      {children}
      <button
        type="button"
        aria-label={`Quitar ${children}`}
        data-demo={demo}
        onClick={onRemove}
        className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-full hover:bg-green-soft2 data-[demo=hover]:bg-green-soft2 ${FOCUS_RING}`}
      >
        <X aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={2.4} />
      </button>
    </span>
  )
}
