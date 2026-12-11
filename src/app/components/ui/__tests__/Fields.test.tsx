// @vitest-environment jsdom
//
// UI-03, board b-w-inputs: text, celular and number fields. The label sits
// above; help or errors sit below. Errors appear when the person leaves the
// field or presses Siguiente — never while still typing — and clear on the
// next valid key. Price and area show commas as typed (ADR-061).
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { useState } from 'react'
import TextField from '../TextField'
import PhoneField from '../PhoneField'
import NumberField from '../NumberField'

afterEach(cleanup)

const required = (v: string) => (v.trim() ? null : 'Escribe tu nombre')

describe('TextField', () => {
  it('puts the label above as an uppercase Gotham Medium label tied to the input', () => {
    render(<TextField label="Nombre" placeholder="Ej. Carmen Silva" />)
    const input = screen.getByLabelText('Nombre')
    expect(input.getAttribute('placeholder')).toBe('Ej. Carmen Silva')
    const label = screen.getByText('Nombre')
    expect(label.className).toMatch(/font-sans/)
    expect(label.className).toMatch(/font-medium/)
    expect(label.className).toMatch(/uppercase/)
  })

  it('does not show an error while typing, only after leaving the field', () => {
    render(<TextField label="Nombre" validate={required} />)
    const input = screen.getByLabelText('Nombre')
    fireEvent.change(input, { target: { value: 'C' } })
    fireEvent.change(input, { target: { value: '' } })
    expect(screen.queryByText('Escribe tu nombre')).toBeNull()
    fireEvent.blur(input)
    expect(screen.getByText('Escribe tu nombre')).toBeTruthy()
  })

  it('links the error with aria-describedby and marks the input invalid', () => {
    render(<TextField label="Nombre" validate={required} />)
    const input = screen.getByLabelText('Nombre')
    fireEvent.blur(input)
    const err = screen.getByText('Escribe tu nombre')
    const msg = err.closest('[id]')!
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toContain(msg.id)
  })

  it('clears the error on the next valid key', () => {
    render(<TextField label="Nombre" validate={required} />)
    const input = screen.getByLabelText('Nombre')
    fireEvent.blur(input)
    fireEvent.change(input, { target: { value: 'C' } })
    expect(screen.queryByText('Escribe tu nombre')).toBeNull()
    expect(input.getAttribute('aria-invalid')).toBeNull()
  })

  it('shows errors at once when the form asks (Siguiente)', () => {
    render(<TextField label="Nombre" validate={required} showErrors />)
    expect(screen.getByText('Escribe tu nombre')).toBeTruthy()
  })

  it('the error box uses the alert-red tokens, no stock colours', () => {
    render(<TextField label="Nombre" error="Escribe tu nombre" />)
    const box = screen.getByLabelText('Nombre').closest('[data-field-box]')!
    expect(box.className).toMatch(/inset-ring-error/)
    expect(box.className).not.toMatch(/red-\d/)
  })

  it('read-only is muted, has no border, and says why underneath', () => {
    render(<TextField label="Recibo a nombre de" value="Sol del Norte S.A.C." readOnly hint="Viene de tu RUC." />)
    const input = screen.getByLabelText('Recibo a nombre de') as HTMLInputElement
    expect(input.readOnly).toBe(true)
    const box = input.closest('[data-field-box]')!
    expect(box.className).toMatch(/bg-surface-muted/)
    expect(input.getAttribute('aria-describedby')).toContain(screen.getByText('Viene de tu RUC.').id)
  })

  it('a warning (unusual value) does not mark the field invalid', () => {
    render(<TextField label="Precio de venta" value="950" readOnly={false} onChange={() => {}} warning="¿US$ 950 para una casa? Revísalo." />)
    const input = screen.getByLabelText('Precio de venta')
    expect(input.getAttribute('aria-invalid')).toBeNull()
    expect(input.closest('[data-field-box]')!.className).toMatch(/inset-ring-boost/)
    expect(screen.getByText('¿US$ 950 para una casa? Revísalo.')).toBeTruthy()
  })
})

describe('PhoneField', () => {
  function Harness() {
    const [digits, setDigits] = useState('')
    return (<><PhoneField label="Celular" value={digits} onValueChange={setDigits} /><output data-testid="out">{digits}</output></>)
  }

  it('shows +51, keeps only digits and groups them 3-3-3', () => {
    render(<Harness />)
    expect(screen.getByText('+51')).toBeTruthy()
    const input = screen.getByLabelText('Celular') as HTMLInputElement
    fireEvent.change(input, { target: { value: '98a7-654 32' } })
    expect(input.value).toBe('987 654 32')
    expect(screen.getByTestId('out').textContent).toBe('98765432')
  })

  it('never takes more than 9 digits', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Celular') as HTMLInputElement
    fireEvent.change(input, { target: { value: '9876543210' } })
    expect(screen.getByTestId('out').textContent).toBe('987654321')
  })

  it('a short number says "Son 9 dígitos" after leaving the field', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Celular')
    fireEvent.change(input, { target: { value: '98765' } })
    expect(screen.queryByText('Son 9 dígitos')).toBeNull()
    fireEvent.blur(input)
    expect(screen.getByText('Son 9 dígitos')).toBeTruthy()
  })

  it('a pasted +51 number keeps the 9 digits', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Celular'), { target: { value: '+51 987 654 321' } })
    expect(screen.getByTestId('out').textContent).toBe('987654321')
  })

  it('uses the phone keyboard and autofill', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Celular')
    expect(input.getAttribute('type')).toBe('tel')
    expect(input.getAttribute('autocomplete')).toBe('tel-national')
  })
})

describe('NumberField (ADR-061)', () => {
  function Harness({ kind = 'price' as 'price' | 'area' }) {
    const [n, setN] = useState<number | null>(null)
    return (
      <>
        {kind === 'price'
          ? <NumberField label="Precio de venta" prefix="US$" onNumberChange={setN} />
          : <NumberField label="Área total" suffix="m²" onNumberChange={setN} />}
        <output data-testid="n">{String(n)}</output>
      </>
    )
  }

  it('shows commas at the 4th digit as the person types', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Precio de venta') as HTMLInputElement
    fireEvent.change(input, { target: { value: '2500', selectionStart: 4 } })
    expect(input.value).toBe('2,500')
    fireEvent.change(input, { target: { value: '2,5000', selectionStart: 6 } })
    expect(input.value).toBe('25,000')
    fireEvent.change(input, { target: { value: '25,0000', selectionStart: 7 } })
    expect(input.value).toBe('250,000')
    expect(screen.getByTestId('n').textContent).toBe('250000')
  })

  it('a point is the decimal point', () => {
    render(<Harness kind="area" />)
    const input = screen.getByLabelText('Área total') as HTMLInputElement
    fireEvent.change(input, { target: { value: '160.5', selectionStart: 5 } })
    expect(input.value).toBe('160.5')
    expect(screen.getByTestId('n').textContent).toBe('160.5')
    expect(screen.getByText('m²')).toBeTruthy()
  })

  it('a paste is read whole and shown with commas', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Precio de venta') as HTMLInputElement
    fireEvent.change(input, { target: { value: '96000', selectionStart: 5 } })
    expect(input.value).toBe('96,000')
  })

  it('opens the number keyboard with decimals', () => {
    render(<Harness />)
    expect(screen.getByLabelText('Precio de venta').getAttribute('inputmode')).toBe('decimal')
  })
})
