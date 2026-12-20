import {
  useCallback, useEffect, useId, useRef, useState,
  type KeyboardEvent, type ReactNode, type RefObject,
} from 'react'
import { Check } from 'lucide-react'

export type MenuEntry =
  | {
      kind?: 'item'
      id: string
      label: string
      icon?: ReactNode
      /** Right side: a count, a hint. */
      trailing?: ReactNode
      /** Second line under the label. */
      description?: string
      /** Let the second line wrap instead of cutting it (a sentence, not a hint). */
      wrapDescription?: boolean
      /** danger = Eliminar (alert red); accent = a green link row; quiet = Cerrar sesión. */
      tone?: 'default' | 'danger' | 'accent' | 'quiet'
      /** Set on one-of-many menus (period, switcher): the row is a menuitemradio. */
      checked?: boolean
      onSelect: () => void
    }
  | { kind: 'separator'; id: string }
  | { kind: 'heading'; id: string; label: string }
  | { kind: 'custom'; id: string; node: ReactNode }

export interface MenuTriggerProps {
  ref: RefObject<HTMLButtonElement | null>
  'aria-haspopup': 'menu'
  'aria-expanded': boolean
  'aria-controls': string | undefined
  onClick: () => void
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void
  open: boolean
}

interface MenuProps {
  /** Names the menu for screen readers. */
  label: string
  entries: MenuEntry[]
  renderTrigger: (p: MenuTriggerProps) => ReactNode
  /** Shown above the rows (the account menu's person). */
  header?: ReactNode
  align?: 'left' | 'right'
  panelClassName?: string
  className?: string
  /** /components page: drawn open, with a row hovered and a row focused. */
  defaultOpen?: boolean
  demoHoverId?: string
  demoFocusId?: string
  /** Draw the panel in the flow (no overlay) — the /components page. */
  inline?: boolean
  /**
   * How a checked row looks. 'tick' (default): a green tick on the right.
   * 'fill': outlined green on soft green, label medium, no tick — the status
   * menu (UI-03b, board b-w-status-notif).
   */
  checkedLook?: 'tick' | 'fill'
}

/**
 * The one menu behind every popover list in UI-03: the account menu, the row
 * ⋯ menu, the agency switcher and the period menu. Opens on click (never on
 * hover). ↑ ↓ move (wrapping), Home/End jump, Enter or Space opens the row,
 * Esc closes and gives focus back to the button that opened it; a click
 * outside or Tab closes it too.
 */
export default function Menu({
  label, entries, renderTrigger, header, align = 'left', panelClassName = 'w-[250px]',
  className = '', defaultOpen = false, demoHoverId, demoFocusId, inline = false, checkedLook = 'tick',
}: MenuProps) {
  const [open, setOpen] = useState(defaultOpen)
  const menuId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // Focus moves into the menu only when a person opened it (not when the
  // /components page draws it open).
  const focusOnOpen = useRef<'first' | 'last' | null>(null)

  const items = () =>
    Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [])

  useEffect(() => {
    if (!open || !focusOnOpen.current) return
    const list = items()
    const checked = list.find((el) => el.getAttribute('aria-checked') === 'true')
    const target = focusOnOpen.current === 'last' ? list[list.length - 1] : checked ?? list[0]
    focusOnOpen.current = null
    target?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }, [])

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items()
    const i = list.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus() }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i < 0 ? list.length - 1 : i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(list.length - 1)
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
    else if (e.key === 'Tab') setOpen(false)
  }

  const trigger = renderTrigger({
    ref: triggerRef,
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    open,
    onClick: () => {
      if (!open) focusOnOpen.current = 'first'
      setOpen((o) => !o)
    },
    onKeyDown: (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        focusOnOpen.current = e.key === 'ArrowUp' ? 'last' : 'first'
        setOpen(true)
      }
    },
  })

  return (
    // Clicks inside never reach what is behind (a table row opens its listing).
    <div ref={wrapRef} className={`relative inline-block ${className}`} onClick={(e) => e.stopPropagation()}>
      {trigger}
      {open && (
        <div
          ref={panelRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className={`${inline ? 'relative mt-2' : `absolute z-50 mt-2 ${align === 'right' ? 'right-0' : 'left-0'}`} rounded-[18px] bg-white p-1.5 shadow-float inset-ring-1 inset-ring-border ${panelClassName}`}
        >
          {header}
          {entries.map((e) => {
            if (e.kind === 'separator') return <div key={e.id} role="separator" className="mx-2 my-1 h-px bg-border" />
            if (e.kind === 'heading')
              return (
                <div key={e.id} role="presentation" className="px-3 pb-1 pt-2.5 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">
                  {e.label}
                </div>
              )
            if (e.kind === 'custom') return <div key={e.id} role="presentation">{e.node}</div>
            const radio = e.checked !== undefined
            const filled = radio && e.checked && checkedLook === 'fill'
            const tone =
              e.tone === 'danger' ? 'text-error-strong' : e.tone === 'accent' ? 'font-medium text-secondary' : e.tone === 'quiet' ? 'text-ink-secondary' : 'text-ink'
            return (
              <button
                key={e.id}
                type="button"
                role={radio ? 'menuitemradio' : 'menuitem'}
                aria-checked={radio ? e.checked : undefined}
                data-menu-item=""
                data-demo={e.id === demoHoverId ? 'hover' : e.id === demoFocusId ? 'focus' : undefined}
                tabIndex={-1}
                onClick={() => { close(true); e.onSelect() }}
                className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-1.5 text-left font-sans text-base outline-none ${filled ? 'bg-green-soft inset-ring-2 inset-ring-secondary' : 'hover:bg-surface-muted data-[demo=hover]:bg-surface-muted'} focus-visible:inset-ring-2 focus-visible:inset-ring-secondary data-[demo=focus]:inset-ring-2 data-[demo=focus]:inset-ring-secondary ${tone}`}
              >
                {e.icon && <span aria-hidden="true" className="flex shrink-0 items-center">{e.icon}</span>}
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${checkedLook === 'fill' ? 'font-medium' : ''}`}>{e.label}</span>
                  {/* The status menu's lines wrap (PUB-23: «Deja de recibir contactos. Avisamos a los otros que la ofrecen», board b-w-status-notif); other menus keep one line. */}
                  {e.description && <span className={`block text-[15px] leading-5 text-ink-secondary ${checkedLook === 'fill' || e.wrapDescription ? '' : 'truncate'}`}>{e.description}</span>}
                </span>
                {e.trailing && <span className="shrink-0 text-[15px] text-ink-secondary">{e.trailing}</span>}
                {radio && e.checked && checkedLook === 'tick' && <Check aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-secondary" strokeWidth={2.4} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
