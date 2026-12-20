// @vitest-environment jsdom
//
// UI-03, board b-w-code: the six-digit code. One field for all six digits so
// SMS autofill and paste fill the whole code; it checks itself when the
// sixth digit arrives; "¿No te llegó el código?" after a minute (ADR-056).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { useState } from 'react'
import CodeField, { type CodeStatus } from '../CodeField'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

function Harness({ status = 'idle' as CodeStatus, onComplete = vi.fn(), onSuccessShown = vi.fn(), onResend = vi.fn(), onChangeNumber = vi.fn() }) {
  const [s, setS] = useState<CodeStatus>(status)
  return (
    <>
      <CodeField
        status={s}
        onComplete={(c) => { onComplete(c); setS('checking') }}
        onSuccessShown={onSuccessShown}
        onResend={onResend}
        onChangeNumber={onChangeNumber}
        onInput={() => setS('idle')}
      />
      <button onClick={() => setS('wrong')}>wrong</button>
      <button onClick={() => setS('right')}>right</button>
    </>
  )
}

const box = () => screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement

describe('CodeField', () => {
  it('is one field built for SMS autofill', () => {
    render(<Harness />)
    const i = box()
    expect(i.getAttribute('autocomplete')).toBe('one-time-code')
    expect(i.getAttribute('inputmode')).toBe('numeric')
    expect(i.getAttribute('maxlength')).toBe('6')
  })

  it('accepts only digits', () => {
    render(<Harness />)
    fireEvent.change(box(), { target: { value: '4a8-2' } })
    expect(box().value).toBe('482')
  })

  it('checks itself when the sixth digit arrives — there is no button', () => {
    const onComplete = vi.fn()
    render(<Harness onComplete={onComplete} />)
    fireEvent.change(box(), { target: { value: '48291' } })
    expect(onComplete).not.toHaveBeenCalled()
    fireEvent.change(box(), { target: { value: '482910' } })
    expect(onComplete).toHaveBeenCalledWith('482910')
    expect(screen.queryByRole('button', { name: /verificar|continuar/i })).toBeNull()
  })

  it('a paste fills the whole code at once, spaces and dashes dropped', () => {
    const onComplete = vi.fn()
    render(<Harness onComplete={onComplete} />)
    fireEvent.change(box(), { target: { value: '482 910' } })
    expect(onComplete).toHaveBeenCalledWith('482910')
  })

  it('a longer paste keeps the first six digits', () => {
    const onComplete = vi.fn()
    render(<Harness onComplete={onComplete} />)
    fireEvent.change(box(), { target: { value: 'Tu código es 4829107' } })
    expect(onComplete).toHaveBeenCalledWith('482910')
  })

  it('while checking it says Revisando… and cannot be edited', () => {
    render(<Harness />)
    fireEvent.change(box(), { target: { value: '482910' } })
    expect(screen.getByText('Revisando…')).toBeTruthy()
    expect(box().readOnly).toBe(true)
  })

  it('a wrong code shows the error, then clears the digits after 300 ms', () => {
    render(<Harness />)
    fireEvent.change(box(), { target: { value: '482917' } })
    fireEvent.click(screen.getByText('wrong'))
    expect(screen.getByText('Ese código no es. Revísalo e inténtalo otra vez.')).toBeTruthy()
    expect(box().getAttribute('aria-invalid')).toBe('true')
    expect(box().getAttribute('aria-describedby')).toContain(screen.getByText('Ese código no es. Revísalo e inténtalo otra vez.').closest('[id]')!.id)
    // W-L136: the help link is there at once, not after a minute.
    expect(screen.getByRole('button', { name: '¿No te llegó el código?' })).toBeTruthy()
    act(() => { vi.advanceTimersByTime(300) })
    expect(box().value).toBe('')
  })

  it('the right code says Listo and reports after 400 ms', () => {
    const onSuccessShown = vi.fn()
    render(<Harness onSuccessShown={onSuccessShown} />)
    fireEvent.change(box(), { target: { value: '482910' } })
    fireEvent.click(screen.getByText('right'))
    expect(screen.getByText('Listo')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(399) })
    expect(onSuccessShown).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(1) })
    expect(onSuccessShown).toHaveBeenCalled()
  })

  it('nothing under the field in the first minute; then "¿No te llegó el código?" opens Enviar otro and Cambiar número', () => {
    const onResend = vi.fn()
    const onChangeNumber = vi.fn()
    render(<Harness onResend={onResend} onChangeNumber={onChangeNumber} />)
    expect(screen.queryByText('¿No te llegó el código?')).toBeNull()
    act(() => { vi.advanceTimersByTime(60_000) })
    fireEvent.click(screen.getByRole('button', { name: '¿No te llegó el código?' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar otro' }))
    expect(onResend).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '¿No te llegó el código?' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar número' }))
    expect(onChangeNumber).toHaveBeenCalled()
  })

  it('when Google refuses to send, it shows the ADR-056 line, not a generic error', () => {
    render(<CodeField status="blocked" onComplete={() => {}} />)
    expect(screen.getByText(/Google está bloqueando los códigos desde tu conexión de internet\. Prueba con los datos móviles de tu celular o desde la app de Oqupa\./)).toBeTruthy()
  })
})
