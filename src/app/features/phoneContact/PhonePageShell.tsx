// VAR-08 — a full page on a phone (m-w-phone1, m-w-phone2): × or ← at the left,
// «Entrar» in the middle, «Paso n de 2» at the right, the two-part bar, then
// the content. Built on <dialog> so focus stays inside and Esc works as in the
// sheets; it covers the screen and follows the part the keyboard leaves free.
import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { useVisibleBox } from './phoneContact'

export default function PhonePageShell({
  isOpen, onClose, onBack, ariaLabel, page, step, total, title = 'Entrar', children,
}: {
  isOpen: boolean
  onClose: () => void
  /** Set on the second page: ← replaces the ×. */
  onBack?: () => void
  ariaLabel: string
  /** data-page: which page is showing. */
  page: string
  step: number
  total: number
  title?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const box = useVisibleBox(isOpen)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (isOpen && !d.open) d.showModal()
    if (!isOpen && d.open) d.close()
  }, [isOpen])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const cancel = (e: Event) => { e.preventDefault(); onClose() }
    d.addEventListener('cancel', cancel)
    return () => d.removeEventListener('cancel', cancel)
  }, [onClose])
  if (!isOpen) return null
  const steps = Array.from({ length: total }, (_, i) => i + 1)
  return (
    <dialog
      ref={ref}
      aria-label={ariaLabel}
      data-window="contact-phone"
      data-page={page}
      style={{ position: 'fixed', left: 0, top: box?.top ?? 0, height: box?.height ?? '100dvh' }}
      className="m-0 max-h-none w-full max-w-none overflow-hidden border-none bg-cream p-0 text-ink backdrop:bg-cream"
    >
      <div className="flex h-full flex-col">
        <div className="px-5 pt-3">
          <div className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2">
            {onBack ? (
              <button type="button" onClick={onBack} aria-label="Atrás" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
                <ArrowLeft className="h-6 w-6" />
              </button>
            ) : (
              <button type="button" onClick={onClose} aria-label="Cerrar" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
                <X className="h-6 w-6" />
              </button>
            )}
            <span className="text-center font-sans text-base font-medium text-ink">{title}</span>
            <span
              role="progressbar"
              aria-label={`${title}: paso ${step} de ${total}`}
              aria-valuemin={1}
              aria-valuemax={total}
              aria-valuenow={step}
              aria-valuetext={`Paso ${step} de ${total}`}
              className="font-sans text-[15px] leading-5 text-ink-secondary"
            >
              {`Paso ${step} de ${total}`}
            </span>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {steps.map((s) => (
              <i key={s} data-on={s <= step ? '' : undefined} className={`h-[5px] flex-1 rounded-[3px] ${s <= step ? 'bg-secondary' : 'bg-surface-strong'}`} />
            ))}
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">{children}</div>
      </div>
    </dialog>
  )
}
