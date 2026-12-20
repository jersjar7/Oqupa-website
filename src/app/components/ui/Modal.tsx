import { useEffect, useId, useRef, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, X } from 'lucide-react'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  /**
   * `center` (default): a centred dialog at every width. `sheet`: a bottom
   * sheet on a phone, the same centred dialog from `sm` up — the website's
   * version of the app's bottom sheets.
   */
  placement?: 'center' | 'sheet'
  /** `white` (default) or the brand `cream`, as the app's cream sheets. */
  surface?: 'white' | 'cream'
  /** Names the dialog for screen readers when it has no title. */
  ariaLabel?: string
  /** Extra `data-*` attributes on the <dialog> (e.g. to mark which dialog it is). */
  dataAttributes?: Record<`data-${string}`, string>
  /** `md` (default) for a short dialog; `lg` (560 px) for two short lists side by side (Eliminar la cuenta); `wide` (840 px) for a two-column window such as Compartir. */
  size?: 'md' | 'lg' | 'wide'
  /** A small grey line left of the (x) when there is no title — e.g. «Le escribiste hace 2 días» (ALN-03). */
  kicker?: string
  /** NEG-15c: draw the kicker as a label (Gotham Medium, upper case), as «TU ASESOR» in E10. */
  kickerAsLabel?: boolean
  /** An Atrás arrow at the left of the header, for a window with steps (ONB-02: Entrar → «Usar mi correo»). */
  onBack?: () => void
  /** ONB-03: «Paso n de total» centred in the header, with the step bar under it (w-signup, concept batch A). */
  step?: { n: number; total: number }
  /** VAR-03: the small grab bar at the top of a phone sheet, as drawn (m-w-share). */
  grabber?: boolean
  /** VAR-08: the contact sheet is drawn without a ×. It stays for VoiceOver and the keyboard (visible on focus); the backdrop and Esc close it too (m-w-contact). */
  hideClose?: boolean
}

export default function Modal({
  isOpen,
  onClose,
  title,
  grabber = false,
  hideClose = false,
  children,
  placement = 'center',
  surface = 'white',
  ariaLabel,
  dataAttributes,
  size = 'md',
  kicker,
  kickerAsLabel = false,
  onBack,
  step,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isOpen) {
      dialog.showModal()
    } else {
      dialog.close()
    }
  }, [isOpen])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleCancel = (e: Event) => {
      e.preventDefault()
      onClose()
    }

    dialog.addEventListener('cancel', handleCancel)
    return () => dialog.removeEventListener('cancel', handleCancel)
  }, [onClose])

  const sheet = placement === 'sheet'
  const wide = size === 'wide'
  const dialogClass = sheet
    ? `mx-0 mb-0 mt-auto w-full max-w-none border-none bg-transparent p-0 shadow-none backdrop:bg-black/50 backdrop:backdrop-blur-sm sm:m-auto ${wide ? 'sm:w-[calc(100%-3rem)] sm:max-w-[840px]' : size === 'lg' ? 'sm:max-w-[560px]' : 'sm:max-w-md'}`
    : // A 1 rem gutter each side on a phone: the dialog used to touch the screen edges.
      `m-auto w-[calc(100%-2rem)] ${wide ? 'max-w-[840px]' : size === 'lg' ? 'max-w-[560px]' : 'max-w-lg'} rounded-2xl border-none bg-transparent p-0 shadow-none backdrop:bg-black/50 backdrop:backdrop-blur-sm`
  const panelClass = [
    surface === 'cream' ? 'bg-cream' : 'bg-white',
    'shadow-large',
    sheet ? 'rounded-t-[22px] sm:rounded-2xl' : 'rounded-2xl',
  ].join(' ')
  const offscreen = sheet ? { opacity: 0, y: 24 } : { opacity: 0, scale: 0.95, y: 8 }

  return (
    <AnimatePresence>
      {isOpen && (
        <dialog
          ref={dialogRef}
          className={dialogClass}
          aria-label={title ? undefined : ariaLabel}
          // Named by its title, so a screen reader (and a test) knows which window it is.
          aria-labelledby={title ? titleId : undefined}
          {...dataAttributes}
          onClick={(e) => {
            if (e.target === dialogRef.current) onClose()
          }}
        >
          <motion.div
            initial={offscreen}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={offscreen}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={panelClass}
          >
            <div className={sheet ? 'p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6' : 'p-6'}>
              {grabber && <div aria-hidden="true" data-grabber="" className="-mt-2 mb-2.5 flex justify-center sm:hidden"><span className="h-1 w-10 rounded-full bg-surface-strong" /></div>}
              {/* Header */}
              <div className="flex items-center justify-between">
                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="-ml-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-ink transition-colors hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                    aria-label="Atrás"
                  >
                    <ArrowLeft className="h-6 w-6" />
                  </button>
                )}
                {!title && step && (
                  // Centred between the arrow and the (x), as drawn; a spacer keeps it centred without an arrow.
                  <>
                    {!onBack && <span className="h-8 w-8" aria-hidden="true" />}
                    <p data-modal-step="" className="flex-1 text-center font-sans text-sm text-ink-secondary">{`Paso ${step.n} de ${step.total}`}</p>
                  </>
                )}
                {!title && !step && kicker && (
                  <p data-modal-kicker="" className={kickerAsLabel
                    ? 'min-w-0 truncate font-sans text-[13px] font-medium uppercase leading-5 tracking-[1px] text-ink-secondary'
                    : 'min-w-0 truncate font-sans text-[15px] leading-5 text-ink-secondary'}>{kicker}</p>
                )}
                {title && (
                  // Roboto Serif Regular, as the app's dialogs — never Gotham, never bold on serif (ADR-038).
                  <h2 id={titleId} className="font-serif text-[22px] font-normal leading-snug text-text-primary">{title}</h2>
                )}
                <button
                  onClick={onClose}
                  className={hideClose ? 'sr-only focus-visible:not-sr-only focus-visible:ml-auto focus-visible:flex focus-visible:h-8 focus-visible:w-8 focus-visible:items-center focus-visible:justify-center focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-secondary' : "ml-auto flex shrink-0 h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-black/5 hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"}
                  aria-label="Cerrar"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {step && (
                <div className="mt-3 flex gap-1.5" aria-hidden="true">
                  {Array.from({ length: step.total }, (_, i) => (
                    <i key={i} data-on={i < step.n ? '' : undefined} className={`h-[5px] flex-1 rounded-[3px] ${i < step.n ? 'bg-secondary' : 'bg-surface-strong'}`} />
                  ))}
                </div>
              )}

              {/* Content */}
              <div className={sheet ? 'mt-2' : 'mt-4'}>{children}</div>
            </div>
          </motion.div>
        </dialog>
      )}
    </AnimatePresence>
  )
}
