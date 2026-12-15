// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

// DISC-21's sign-in seam. DISC-11 builds the website's one «Entrar» window;
// until it is merged, the contact gate opens the existing sign-in page with
// the listing as the errand. DISC-11 plugs its window in with one call and
// nothing else changes.

import { ContactSignIn, registerContactSignInWindow, type ContactSignInProps } from '../signInSeam'
import { peekReturnUrl } from '@/lib/utils'

beforeEach(() => {
  localStorage.clear()
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
afterEach(() => {
  cleanup()
  registerContactSignInWindow(null)
})

function renderGate(props: Partial<ContactSignInProps> = {}) {
  const onClose = vi.fn()
  render(
    <MemoryRouter initialEntries={['/property/l1']}>
      <Routes>
        <Route path="/property/:id" element={<ContactSignIn open title="Entra para contactar" body="Confirma tu celular para escribirle a Lucía." returnTo="/property/l1#contactar" onClose={onClose} {...props} />} />
        <Route path="/app/login" element={<p>PANTALLA DE INGRESO</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return onClose
}

describe('the default window (before DISC-11)', () => {
  it('shows the gate words over the listing', () => {
    renderGate()
    expect(screen.getByRole('heading', { name: 'Entra para contactar' })).toBeTruthy()
    expect(screen.getByText('Confirma tu celular para escribirle a Lucía.')).toBeTruthy()
  })

  it('ENTRAR keeps the listing as the errand and opens the sign-in page', () => {
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }))
    expect(peekReturnUrl()?.url).toBe('/property/l1#contactar')
    expect(screen.getByText('PANTALLA DE INGRESO')).toBeTruthy()
  })

  it('Ahora no closes it and stores nothing', () => {
    const onClose = renderGate()
    fireEvent.click(screen.getByRole('button', { name: /ahora no/i }))
    expect(onClose).toHaveBeenCalled()
    expect(peekReturnUrl()).toBeNull()
  })
})

describe('DISC-11 plugs in', () => {
  it('a registered window replaces the default, with the same words and errand', () => {
    registerContactSignInWindow((p) => <p>VENTANA DISC-11: {p.title} · {p.returnTo}</p>)
    renderGate()
    expect(screen.getByText('VENTANA DISC-11: Entra para contactar · /property/l1#contactar')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^entrar$/i })).toBeNull()
  })
})
