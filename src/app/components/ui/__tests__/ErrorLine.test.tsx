// @vitest-environment jsdom
//
// COV-07 — the red line the concept draws under a field or a form when
// something failed (w-forgot-offline C83, w-newpass-offline C84,
// w-x-password-wrong C80, w-x-phonechange-save C38): the (!) and the words in
// alert red, read out at once.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import ErrorLine from '../ErrorLine'
import Input from '../Input'

afterEach(cleanup)

describe('ErrorLine', () => {
  it('says the words with the (!) beside them, as an alert', () => {
    render(<ErrorLine>Error de conexión a internet. Verifica tu conexión e intenta de nuevo.</ErrorLine>)
    const line = screen.getByRole('alert')
    expect(line.textContent).toBe('Error de conexión a internet. Verifica tu conexión e intenta de nuevo.')
    expect(line.querySelector('svg')).toBeTruthy()
    expect(line.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(line.className).toMatch(/text-error-strong/)
  })
})

describe('Input errorIcon', () => {
  it('draws the field error as the (!) line and marks the field', () => {
    render(<Input label="Contraseña actual" type="password" error="Esa no es tu contraseña actual." errorIcon />)
    const field = screen.getByLabelText('Contraseña actual')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    const line = screen.getByRole('alert')
    expect(line.textContent).toBe('Esa no es tu contraseña actual.')
    expect(line.querySelector('svg')).toBeTruthy()
    expect(field.getAttribute('aria-describedby')).toBe(line.id)
  })

  it('without errorIcon the line stays as it was (screens outside the concept switches)', () => {
    render(<Input label="Correo" error="Ingresa un correo válido" />)
    expect(screen.getByRole('alert').querySelector('svg')).toBeNull()
  })
})
