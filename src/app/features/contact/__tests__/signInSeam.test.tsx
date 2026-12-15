// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

// DISC-21's sign-in seam. DISC-11 builds the website's one «Entrar» window;
// until it is merged, the contact gate opens the existing sign-in page with
// the listing as the errand. DISC-11 plugs its window in with one call and
// nothing else changes.

const sw = vi.hoisted(() => ({ webAccount: false }))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccount: () => sw.webAccount }))

import { act } from '@testing-library/react'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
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
  sw.webAccount = false
  act(() => useEntrarStore.getState().closeEntrar())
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

describe('with DISC-11 (webAccount on): the one Entrar window', () => {
  function renderWith(onLeave = vi.fn()) {
    sw.webAccount = true
    const onClose = renderGate({ onLeaveToSignIn: onLeave })
    return { onClose, onLeave }
  }
  it('opens Entrar with the gate words and the listing as the way back', () => {
    renderWith()
    const st = useEntrarStore.getState()
    expect(st.isOpen).toBe(true)
    expect(st.contact).toEqual({ title: 'Entra para contactar', body: 'Confirma tu celular para escribirle a Lucía.', returnTo: '/property/l1#contactar' })
    expect(screen.queryByRole('button', { name: /^entrar$/i })).toBeNull()
  })
  it('dismissed: the gate closes', () => {
    const { onClose, onLeave } = renderWith()
    act(() => useEntrarStore.getState().closeEntrar())
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onLeave).not.toHaveBeenCalled()
  })
  it('left for the email page: counted as leaving to sign in', () => {
    const { onClose, onLeave } = renderWith()
    act(() => useEntrarStore.getState().closeEntrar('left'))
    expect(onLeave).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
  })
  it('withdrawn by the listing (open goes false): Entrar closes too', () => {
    sw.webAccount = true
    const props = { title: 'T', body: 'B', returnTo: '/property/l1#contactar', onClose: vi.fn() }
    const view = render(<MemoryRouter><ContactSignIn open {...props} /></MemoryRouter>)
    expect(useEntrarStore.getState().isOpen).toBe(true)
    view.rerender(<MemoryRouter><ContactSignIn open={false} {...props} /></MemoryRouter>)
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
  it('signed in over the page: onSignedIn only — the listing carries on, and Entrar is not reopened', () => {
    sw.webAccount = true
    const onSignedIn = vi.fn()
    const onClose = renderGate({ onSignedIn })
    act(() => useEntrarStore.getState().closeEntrar('signed-in'))
    expect(onSignedIn).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
  })
  it('signed in over the page: neither close callback — the listing carries on, and Entrar is not reopened', () => {
    const { onClose, onLeave } = renderWith()
    act(() => useEntrarStore.getState().closeEntrar('signed-in'))
    expect(onClose).not.toHaveBeenCalled()
    expect(onLeave).not.toHaveBeenCalled()
    expect(useEntrarStore.getState().isOpen).toBe(false)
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
