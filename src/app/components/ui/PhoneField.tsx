import { forwardRef } from 'react'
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
      onChange={(e) => onValueChange(phoneDigitsFrom(e.target.value))}
      validate={(text) => {
        const d = text.replace(/\D/g, '')
        return optional && d.length === 0 ? null : validatePhone(d)
      }}
      {...props}
    />
  )
})

export default PhoneField
