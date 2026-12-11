import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle } from 'lucide-react'
import Button from './Button'

interface ConfirmDialogProps {
  open: boolean
  title: string
  body?: ReactNode
  /** The action: "Quitar", "Eliminar". */
  confirmLabel: string
  cancelLabel?: string
  /** `destructive` (default, red outline) or `main` (green) for a serious but safe action. */
  tone?: 'destructive' | 'main'
  /** The action is running: Esc, the backdrop and Cancelar do nothing. */
  saving?: boolean
  /** It failed: the window stays open, nothing changed, and this line says so. */
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
  /** /components page: drawn inside its box, without taking focus. */
  inline?: boolean
  /** /components page: draw Cancelar with the keyboard-focus ring. */
  demoFocus?: boolean
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Asks before something that can't be undone (UI-03, board b-w-modal):
 * deleting, removing a person. Marking sold or rented acts at once with
 * Deshacer instead, and success is always a toast, never a window.
 *
 * Focus starts on the safe button; Enter never confirms a destructive action;
 * Tab stays inside; Esc (or the backdrop) closes it except while saving; a
 * failure keeps it open with the reason. Focus returns to what opened it.
 */
export default function ConfirmDialog({
  open, title, body, confirmLabel, cancelLabel = 'Cancelar', tone = 'destructive',
  saving = false, error = null, onConfirm, onCancel, inline = false, demoFocus = false,
}: ConfirmDialogProps) {
  const id = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const savingRef = useRef(saving)
  savingRef.current = saving

  const confirmRef = useRef<HTMLButtonElement>(null)

  // Cancelar turns off while saving. Safari drops focus from a button that
  // becomes disabled, out of the window: hand it to the busy action button,
  // which stays focusable (aria-disabled), so focus never leaves.
  useLayoutEffect(() => {
    if (open && saving && document.activeElement === cancelRef.current) confirmRef.current?.focus()
  }, [open, saving])

  useEffect(() => {
    if (!open || inline) return
    const opener = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    return () => { opener?.focus?.() }
  }, [open, inline])

  if (!open) return null

  const close = () => { if (!savingRef.current) onCancel() }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    }
    if (e.key === 'Tab') {
      const list = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
      if (!list.length) return
      const first = list[0]!
      const last = list[list.length - 1]!
      const i = list.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (i === list.length - 1 || i < 0)) { e.preventDefault(); first.focus() }
    }
  }

  const dialog = (
    <div className={`${inline ? 'absolute' : 'fixed'} inset-0 z-[100] flex items-center justify-center p-4`}>
      <div
        data-testid="dialog-backdrop"
        aria-hidden="true"
        onClick={close}
        className="absolute inset-0 bg-ink/40"
      />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={body ? `${id}-body` : undefined}
        onKeyDown={onKeyDown}
        className="relative flex w-full max-w-[400px] flex-col gap-2.5 rounded-sheet bg-white p-5 shadow-float sm:p-6"
      >
        <h2 id={`${id}-title`} className="font-serif text-[22px] font-normal leading-7 text-ink">{title}</h2>
        {body && <p id={`${id}-body`} className="text-base text-ink-secondary">{body}</p>}
        {error && (
          <p role="alert" className="flex items-start gap-1.5 text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] shrink-0 text-error" />{error}
          </p>
        )}
        <div className="mt-2 flex flex-wrap-reverse justify-end gap-2">
          <Button ref={cancelRef} variant="outline" size="sm" disabled={saving} demo={demoFocus ? 'focus' : undefined} onClick={close}>
            {cancelLabel}
          </Button>
          <Button
            ref={confirmRef}
            variant={tone}
            size="sm"
            isLoading={saving}
            className="min-w-[120px]"
            // Enter never confirms: only a click (or Space) does.
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )

  return inline ? dialog : createPortal(dialog, document.body)
}
