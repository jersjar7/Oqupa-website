import { forwardRef, type ChangeEvent } from 'react'
import TextField, { type TextFieldProps } from './TextField'

/** Peru mobile numbers: 9 digits after +51. */
export const PHONE_DIGITS = 9

/** "987654321" → "987 654 321" (as far as it goes). */
export function formatPhoneDigits(digits: string): string {
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim()
}

/** What was typed or pasted → the national digits, at most 9 ("+51 987…" drops the 51). */
export function phoneDigitsFrom(raw: string): string {
  let d = raw.replace(/\D/g, '')
  if (raw.trim().startsWith('+51') || (d.length > PHONE_DIGITS && d.startsWith('51'))) d = d.slice(2)
  return d.slice(0, PHONE_DIGITS)
}

export function validatePhone(digits: string): string | null {
  if (digits.length === 0) return 'Escribe tu celular'
  return digits.length === PHONE_DIGITS ? null : `Son ${PHONE_DIGITS} dígitos`
}

const digitCount = (s: string) => (s.match(/\d/g) ?? []).length

/** The offset in a shown number right after its `n`-th digit. */
function offsetAfterDigit(shown: string, n: number): number {
  if (n <= 0) return 0
  let seen = 0
  for (let i = 0; i < shown.length; i++) {
    if (/\d/.test(shown[i]!) && ++seen === n) return i + 1
  }
  return shown.length
}

/**
 * One edit of the phone box: `prevShown` is what it showed ("987 654"),
 * `next` what the browser made of the key or paste, with its caret. Returns
 * the digits to keep and where the caret goes in their 3-3-3 form:
 * - the caret stays right after the digit typed, wherever it was typed;
 * - deleting a space deletes the digit before it (Backspace) or after it
 *   (Delete), so the key always does something;
 * - a tenth digit typed is refused; a longer paste keeps the first nine.
 */
export function phoneAsTyped(
  prevShown: string,
  next: { text: string; caret: number },
  hint: 'backward' | 'forward' | null = null,
): { digits: string; caret: number } {
  const prevDigits = prevShown.replace(/\D/g, '')
  const nextDigitsRaw = next.text.replace(/\D/g, '')
  let before = digitCount(next.text.slice(0, next.caret))
  let digits: string

  if (nextDigitsRaw === prevDigits && next.text.length < prevShown.length) {
    // Only a space went: take the digit next to it instead.
    const at = hint === 'forward' ? before : before - 1
    if (at < 0 || at >= prevDigits.length) return { digits: prevDigits, caret: offsetAfterDigit(formatPhoneDigits(prevDigits), before) }
    digits = prevDigits.slice(0, at) + prevDigits.slice(at + 1)
    before = at
  } else if (
    prevDigits.length === PHONE_DIGITS &&
    nextDigitsRaw.length === PHONE_DIGITS + 1 &&
    !next.text.trim().startsWith('+')
  ) {
    // Full already: the key typed is refused, the caret stays where it was.
    digits = prevDigits
    before = Math.max(0, before - 1)
  } else {
    digits = phoneDigitsFrom(next.text)
    // The same "+51" rule as phoneDigitsFrom: those two digits are not the number.
    const countryCode = next.text.trim().startsWith('+51') || (nextDigitsRaw.length > PHONE_DIGITS && nextDigitsRaw.startsWith('51'))
    before = Math.max(0, before - (countryCode ? 2 : 0))
  }
  before = Math.min(before, digits.length)
  return { digits, caret: offsetAfterDigit(formatPhoneDigits(digits), before) }
}

function deleteHint(e: ChangeEvent<HTMLInputElement>): 'backward' | 'forward' | null {
  const type = (e.nativeEvent as InputEvent | undefined)?.inputType
  return type === 'deleteContentBackward' ? 'backward' : type === 'deleteContentForward' ? 'forward' : null
}

interface PhoneFieldProps extends Omit<TextFieldProps, 'value' | 'defaultValue' | 'onChange' | 'prefix' | 'validate'> {
  /** The digits only, e.g. "987654321". */
  value: string
  onValueChange: (digits: string) => void
  /** Required by default: an empty field says "Escribe tu celular". */
  optional?: boolean
}

/**
 * Celular (UI-03, board b-w-inputs): "+51" before the number, digits only,
 * shown 3-3-3. Leaving it short says "Son 9 dígitos".
 */
const PhoneField = forwardRef<HTMLInputElement, PhoneFieldProps>(function PhoneField(
  { value, onValueChange, optional = false, ...props },
  ref,
) {
  return (
    <TextField
      ref={ref}
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      prefix={<><span>+51</span><span aria-hidden="true" className="h-[22px] w-px bg-separator" /></>}
      value={formatPhoneDigits(value)}
      onChange={(e) => {
        const el = e.currentTarget
        const r = phoneAsTyped(formatPhoneDigits(value), { text: el.value, caret: el.selectionStart ?? el.value.length }, deleteHint(e))
        // Write the shown text and caret now, so React's re-render with the
        // same text leaves the caret where the person is typing.
        const shown = formatPhoneDigits(r.digits)
        if (el.value !== shown) el.value = shown
        try {
          if (el.ownerDocument.activeElement === el) el.setSelectionRange(r.caret, r.caret)
        } catch {
          // Some input types refuse a selection; the text is still right.
        }
        onValueChange(r.digits)
      }}
      validate={(text) => {
        const d = text.replace(/\D/g, '')
        return optional && d.length === 0 ? null : validatePhone(d)
      }}
      {...props}
    />
  )
})

export default PhoneField
