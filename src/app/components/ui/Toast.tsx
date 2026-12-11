import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, Check, X } from 'lucide-react'

export interface ToastSpec {
  kind: 'done' | 'error'
  message: string
  action?: { label: string; onClick: () => void }
}

/** How long a toast stays (board b-w-modal). A failed toast stays until closed. */
export const TOAST_MS = 4000
export const TOAST_WITH_ACTION_MS = 6000

const ToastContext = createContext<{ show: (t: ToastSpec) => void; dismiss: () => void } | null>(null)

/** The page's single toast (one at a time). Use inside <ToastProvider>. */
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast needs a <ToastProvider>')
  return ctx
}

interface ToastViewProps extends ToastSpec {
  onClose?: () => void
  onMouseEnter?: () => void
  onMouseLeave?: () => void
  className?: string
}

/** One toast, drawn: ink, white text, bold underlined action, × only on failure. */
export function ToastView({ kind, message, action, onClose, onMouseEnter, onMouseLeave, className = '' }: ToastViewProps) {
  return (
    <div
      data-testid="toast"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`flex w-full max-w-[380px] items-center gap-3 rounded-[16px] bg-ink px-4 py-3.5 font-sans text-[15px] leading-5 text-white shadow-float ${className}`}
    >
      {kind === 'done'
        ? <Check aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2.4} />
        : <AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2.2} />}
      <span className="min-w-0 flex-1">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => { action.onClick(); onClose?.() }}
          className="shrink-0 cursor-pointer whitespace-nowrap rounded font-bold text-white underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {action.label}
        </button>
      )}
      {kind === 'error' && (
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="-mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
        >
          <X aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} />
        </button>
      )}
    </div>
  )
}

/**
 * Toasts say what just happened (UI-03, board b-w-modal). One at a time,
 * bottom left, above everything. Done leaves after 4 s; with an action
 * (Deshacer) 6 s, and hover keeps it open; a failed toast stays until closed
 * with ×. Success is always a toast, never a window.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastSpec & { id: number }) | null>(null)
  const [hovered, setHovered] = useState(false)
  const seq = useRef(0)

  const show = useCallback((t: ToastSpec) => { setHovered(false); setToast({ ...t, id: ++seq.current }) }, [])
  const dismiss = useCallback(() => setToast(null), [])

  useEffect(() => {
    if (!toast || toast.kind === 'error' || hovered) return
    const t = setTimeout(() => setToast(null), toast.action ? TOAST_WITH_ACTION_MS : TOAST_MS)
    return () => clearTimeout(t)
  }, [toast, hovered])

  return (
    <ToastContext.Provider value={{ show, dismiss }}>
      {children}
      <div
        data-testid="toast-region"
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed bottom-4 left-4 right-4 z-[200] flex sm:bottom-6 sm:left-6 sm:right-auto"
      >
        {toast && (
          <ToastView
            key={toast.id}
            {...toast}
            className="pointer-events-auto animate-[slide-up_0.2s_ease-out_both]"
            onClose={dismiss}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          />
        )}
      </div>
    </ToastContext.Provider>
  )
}
