import { useEffect, useId, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { InlineSpinner } from './states'

export const CODE_LENGTH = 6
/** "¿No te llegó el código?" appears after this long (ADR-056). */
export const RESEND_AFTER_MS = 60_000
/** A wrong code shakes once, then the digits clear. */
export const WRONG_CLEAR_MS = 300
/** The right code shows "Listo" this long before the window closes. */
export const RIGHT_HOLD_MS = 400

/** ADR-056's line when Google refuses to send the SMS. */
export const GOOGLE_BLOCKED_LINE =
  'Google está bloqueando los códigos desde tu conexión de internet. Prueba con los datos móviles de tu celular o desde la app de Oqupa.'

/**
 * The code in a pasted SMS: the ONE run of six digits in it, allowing one
 * space or dash in the middle ("482 910"). "Tu código de 6 dígitos es 482910"
 * is 482910, not 648291. A run that is part of a longer group ("+51 987 654
 * 321", "987-654-321") is not a code, and two candidates are no answer: null.
 */
export function codeFromPaste(text: string): string | null {
  const runs = [...text.matchAll(/(?<!\d[ -]?)(\d{3})[ -]?(\d{3})(?![ -]?\d)/g)]
  return runs.length === 1 ? runs[0]![1]! + runs[0]![2]! : null
}

/** ONB-04 (B27 / B35): the code expired — the code stays, marked, under this line. */
export const CODE_EXPIRED_LINE = 'Este código ya venció. Pide uno nuevo.'
/** ONB-04 (B28 / B36): too many tries — the field empties and locks. */
export const CODE_LOCKED_LINE = 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo.'

export type CodeStatus = 'idle' | 'checking' | 'wrong' | 'right' | 'blocked' | 'expired' | 'locked'

interface CodeFieldProps {
  status: CodeStatus
  /** The sixth digit arrived (typed, pasted or autofilled). */
  onComplete: (code: string) => void
  /** Any edit — the caller usually puts the status back to idle. */
  onInput?: (code: string) => void
  /** 400 ms after "Listo": close the window. */
  onSuccessShown?: () => void
  onResend?: () => void
  onChangeNumber?: () => void
  /** /components page: start with digits / with the help link already showing. */
  initialCode?: string
  showHelpNow?: boolean
  autoFocus?: boolean
  /** Full width of its window (DISC-21, concept B9) instead of 326 px. */
  wide?: boolean
  /** VAR-08 (m-w-phone2): the field is drawn empty, with no hint text. */
  bare?: boolean
}

/**
 * The six-digit code (UI-03, board b-w-code). ONE field for all six digits
 * (autocomplete="one-time-code"), so the browser's SMS autofill and a paste
 * fill the whole code at once. Only digits are accepted. There is no button:
 * the code is checked the moment the sixth digit arrives.
 */
export default function CodeField({
  status, onComplete, onInput, onSuccessShown, onResend, onChangeNumber,
  initialCode = '', showHelpNow = false, autoFocus = false, wide = false, bare = false,
}: CodeFieldProps) {
  const id = useId()
  const [code, setCode] = useState(initialCode)
  const [pasted, setPasted] = useState(false)
  const [helpReady, setHelpReady] = useState(showHelpNow)
  const [helpOpen, setHelpOpen] = useState(false)
  // "Enviar otro" waits a minute again after each new code (ADR-056).
  const [sentAt, setSentAt] = useState(0)
  const [resendReady, setResendReady] = useState(true)
  const successRef = useRef(onSuccessShown)
  successRef.current = onSuccessShown
  const codeRef = useRef(code)
  codeRef.current = code

  useEffect(() => {
    if (showHelpNow) return
    const t = setTimeout(() => setHelpReady(true), RESEND_AFTER_MS)
    return () => clearTimeout(t)
  }, [showHelpNow])

  useEffect(() => {
    if (sentAt === 0) return
    setResendReady(false)
    const t = setTimeout(() => setResendReady(true), RESEND_AFTER_MS)
    return () => clearTimeout(t)
  }, [sentAt])

  useEffect(() => {
    if (status === 'wrong') {
      // Clear only the code that was wrong: digits typed since then stay.
      const wrong = codeRef.current
      const t = setTimeout(() => setCode((c) => (c === wrong ? '' : c)), WRONG_CLEAR_MS)
      return () => clearTimeout(t)
    }
    if (status === 'locked') {
      setCode('')
      setHelpOpen(false)
      return
    }
    if (status === 'right') {
      const t = setTimeout(() => successRef.current?.(), RIGHT_HOLD_MS)
      return () => clearTimeout(t)
    }
  }, [status])

  const checking = status === 'checking' || status === 'right'
  // ONB-04: a code that can no longer be checked takes no typing; the window
  // offers «Enviar otro código» and «Cambiar número» instead of the help link.
  const stopped = status === 'expired' || status === 'locked'

  const accept = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, CODE_LENGTH)
    // Several digits at once is a paste or the SMS autofill.
    setPasted(next.length - code.length > 1 && next.length === CODE_LENGTH)
    setCode(next)
    onInput?.(next)
    if (next.length === CODE_LENGTH) onComplete(next)
  }
  const msgId = `${id}-msg`
  const look =
    status === 'wrong'
      ? 'inset-ring-2 inset-ring-error animate-[shake_0.3s_ease-in-out_both]'
      : status === 'expired'
        ? 'bg-white inset-ring-2 inset-ring-error'
      : status === 'locked'
        ? 'bg-surface-muted text-ink-secondary'
      : status === 'right'
        ? 'inset-ring-2 inset-ring-secondary'
        : status === 'checking'
          ? 'bg-surface-muted text-ink-secondary'
          : pasted
            ? 'bg-green-soft inset-ring-2 inset-ring-secondary'
            : 'bg-white inset-ring-1 inset-ring-separator focus:inset-ring-2 focus:inset-ring-secondary'

  return (
    <div className={`flex w-full ${wide ? '' : 'max-w-[326px] '}flex-col gap-2.5`}>
      <input
        id={id}
        aria-label="Código de 6 dígitos"
        // Locked, the field is drawn empty (B28): no placeholder.
        placeholder={status === 'locked' || bare ? undefined : 'Código de 6 dígitos'}
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={CODE_LENGTH}
        autoFocus={autoFocus}
        value={code}
        readOnly={checking || stopped}
        aria-invalid={status === 'wrong' || status === 'expired' ? 'true' : undefined}
        aria-describedby={status !== 'idle' ? msgId : undefined}
        onChange={(e) => accept(e.target.value)}
        // maxLength would cut "482 910" to "482 91" before the spaces are
        // dropped, so a paste is read here, digits first.
        onPaste={(e) => {
          const text = e.clipboardData?.getData('text') ?? ''
          if (!text) return
          e.preventDefault()
          if (checking || stopped) return
          // A whole code replaces whatever was in the field.
          const whole = codeFromPaste(text)
          if (whole) { accept(whole); return }
          const el = e.currentTarget
          const start = el.selectionStart ?? code.length
          const end = el.selectionEnd ?? code.length
          accept(code.slice(0, start) + text.replace(/\D/g, '') + code.slice(end))
        }}
        className={`h-[58px] w-full rounded-chip px-3.5 font-sans text-2xl font-medium tracking-[8px] text-ink outline-none transition-shadow placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-ink-tertiary ${look}`}
      />
      <div id={msgId} role="status" aria-live="polite">
        {status === 'checking' && (
          <span className="flex items-center gap-2 text-[15px] leading-5 text-ink-secondary">
            <InlineSpinner size={17} className="text-secondary" />Revisando…
          </span>
        )}
        {status === 'wrong' && (
          <span className="flex items-center gap-1.5 text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="h-[17px] w-[17px] text-error" />Ese código no es. Revísalo e inténtalo otra vez.
          </span>
        )}
        {status === 'right' && (
          <span className="flex items-center gap-1.5 text-[15px] leading-5 text-secondary">
            <CheckCircle2 aria-hidden="true" className="h-[17px] w-[17px]" />Listo
          </span>
        )}
        {stopped && (
          <span className="flex items-start gap-1.5 text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] shrink-0 text-error" />
            {status === 'expired' ? CODE_EXPIRED_LINE : CODE_LOCKED_LINE}
          </span>
        )}
        {status === 'blocked' && (
          <span className="flex items-start gap-1.5 text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] shrink-0 text-error" />{GOOGLE_BLOCKED_LINE}
          </span>
        )}
      </div>
      {(helpReady || status === 'wrong') && !stopped && (
        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            aria-expanded={helpOpen}
            onClick={() => setHelpOpen((o) => !o)}
            className="cursor-pointer rounded font-sans text-base font-medium text-secondary underline underline-offset-[3px] hover:text-green-d focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
          >
            ¿No te llegó el código?
          </button>
          {helpOpen && (
            <div className="flex flex-wrap gap-2">
              {[...(resendReady ? [['Enviar otro', onResend]] : []), ['Cambiar número', onChangeNumber]].map(([label, fn]) => (
                <button
                  key={label as string}
                  type="button"
                  onClick={() => {
                    setHelpOpen(false)
                    if (label === 'Enviar otro') setSentAt((n) => n + 1)
                    ;(fn as (() => void) | undefined)?.()
                  }}
                  className="h-10 cursor-pointer rounded-full bg-green-soft px-4 font-sans text-sm font-bold uppercase tracking-[1px] text-green-d hover:bg-green-soft2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                >
                  {label as string}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
