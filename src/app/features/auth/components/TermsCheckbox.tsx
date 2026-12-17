import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'

/**
 * Clickwrap (Jerson approved the mockup 2026-12-12): the one acceptance of the
 * Términos and the Política de privacidad. Unticked by default. On "Crea tu
 * cuenta" every way in waits for it; on "Entra a Oqupa" it appears only in the
 * new-account sheet (NewAccountTermsSheet). Same box as the shared Checkbox,
 * drawn with a green edge while unticked (too faint on cream otherwise — the
 * app does the same).
 *
 * His one fix: the box is centred on the first line's capitals. Gotham Book
 * 15/21: the baseline sits 16.07 px below the line top (ascent 0.907, descent
 * 0.165, so 2.46 px of half-leading) and the capitals are 0.70 × 15 tall, so
 * their middle is 10.82 px down. A 24 px box centred there starts 1.18 px
 * above the text: -mt-[1.18px]. Measured on the rendered page, not assumed.
 */
export default function TermsCheckbox({
  checked,
  onChange,
  error,
  short = false,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  /** ONB-03 (w-signup-name-error): the red edge and the line under the words. */
  error?: string | null
  /** ONB-03: batch A's words, «… y la Política de privacidad.» (no «de Oqupa»). */
  short?: boolean
}) {
  return (
    <label
      data-testid="terms-checkbox"
      className="flex cursor-pointer items-start gap-3 text-left"
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-labelledby="terms-checkbox-text"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'terms-checkbox-error' : undefined}
        onClick={() => onChange(!checked)}
        className={`-mt-[1.18px] inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-[7px] transition-colors ${FOCUS_RING} ${
          checked ? 'bg-secondary text-white' : error ? 'bg-white inset-ring-2 inset-ring-error' : 'bg-white inset-ring-2 inset-ring-secondary'
        }`}
      >
        {checked && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
      </button>
      <span className="flex flex-col gap-1">
      <span id="terms-checkbox-text" className="font-sans text-[15px] leading-[21px] text-ink">
        Acepto los{' '}
        <Link to="/terms" target="_blank" className="font-medium text-secondary underline hover:text-secondary-hover">
          Términos
        </Link>{' '}
        y la{' '}
        {/* "Política de privacidad de Oqupa." stays whole on one line (design review 2). */}
        <span className="whitespace-nowrap">
          <Link to="/privacy" target="_blank" className="font-medium text-secondary underline hover:text-secondary-hover">
            {/* No break inside the link (review round 1). */}
            Política{'\u00A0'}de{'\u00A0'}privacidad
          </Link>
          {short ? '.' : ' de Oqupa.'}
        </span>
      </span>
      {error && <span id="terms-checkbox-error" className="font-sans text-sm text-error-strong">{error}</span>}
      </span>
    </label>
  )
}
