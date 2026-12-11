import { forwardRef } from 'react'
import TextField, { type TextFieldProps } from './TextField'
import { formatSavedNumber, useGroupedNumberBox } from '@/lib/groupedNumber'
import { parseLocaleNumber } from '@/lib/localeNumber'

interface NumberFieldProps extends Omit<TextFieldProps, 'value' | 'defaultValue' | 'onChange'> {
  /** The number the box starts with. */
  initialValue?: number | null
  /** Every change: the number read from the box (null when empty or unreadable). */
  onNumberChange?: (n: number | null, text: string) => void
}

/**
 * Price and area (UI-03, board b-w-inputs; ADR-061): thousands get commas as
 * the person types ("250,000"), a point is the decimal point, the caret
 * stays put. The grouping is the same shared rule as the Publicar wizard
 * (`useGroupedNumberBox`), so a number means the same everywhere.
 */
const NumberField = forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(
  { initialValue = null, onNumberChange, onSelect, onKeyDown, onFocus, onMouseUp, ...props },
  ref,
) {
  const { inputProps } = useGroupedNumberBox(formatSavedNumber(initialValue), (text) => {
    const n = parseLocaleNumber(text)
    onNumberChange?.(typeof n === 'number' ? n : null, text)
  })
  // The box needs these to remember the caret; the caller's still run.
  const both = <E,>(mine: (e: E) => void, theirs?: (e: E) => void) => (e: E) => { mine(e); theirs?.(e) }
  return (
    <TextField
      ref={ref}
      inputMode="decimal"
      autoComplete="off"
      {...props}
      {...inputProps}
      onSelect={both(inputProps.onSelect, onSelect)}
      onKeyDown={both(inputProps.onKeyDown, onKeyDown)}
      onFocus={both(inputProps.onFocus, onFocus)}
      onMouseUp={both(inputProps.onMouseUp, onMouseUp)}
    />
  )
})

export default NumberField
