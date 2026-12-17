// @vitest-environment jsdom
// ONB-02 — Ajustes · Cambiar correo (w-x-emailchange) and «Revisa tu correo
// nuevo» (w-x-emailsent). The address changes only when the link sent to the
// NEW address is opened; until then she signs in with the old one. Whether the
// new address already has an account is never said (ADR-026). The current
// password is proved every time (hostile review #1: a session left open on a
// shared computer must not be able to move the account to another inbox).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  svc: { requestEmailChange: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
  remember: vi.fn(),
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/lib/emailChange', async (orig) => ({
  ...(await orig<typeof import('@/lib/emailChange')>()),
  rememberPendingEmailChange: h.remember,
}))

const { default: ChangeEmailModal } = await import('../ChangeEmailModal')

const fail = (code: string) => Object.assign(new Error(code), { code })
const OLD = 'carmen.silva@example.com'
const NEW = 'carmen.nuevo@example.com'

function renderModal() {
  const onClose = vi.fn()
  render(<ChangeEmailModal open currentEmail={OLD} onClose={onClose} />)
  return { onClose }
}
const typeEmail = (v: string) => {
  fireEvent.change(screen.getByLabelText('Correo'), { target: { value: v } })
  fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: 'Secreta1!' } })
}
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))

beforeEach(() => {
  h.svc.requestEmailChange.mockReset()
  h.toast.success.mockReset()
  h.toast.error.mockReset()
  h.remember.mockReset()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)

describe('w-x-emailchange', () => {
  it('draws the window: title, the line, the field and the current password, CANCELAR and ENVIAR ENLACE', () => {
    renderModal()
    expect(screen.getByLabelText('Contraseña actual')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Tu nuevo correo' })).toBeTruthy()
    expect(screen.getByText('Te enviaremos un enlace para confirmarlo. Hasta entonces seguimos usando el actual.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enviar enlace' })).toBeTruthy()
  })

  it('refuses a bad address and the same address before sending', async () => {
    renderModal()
    typeEmail('carmen@')
    send()
    expect(await screen.findByText('Ingresa un correo válido.')).toBeTruthy()
    typeEmail(' Carmen.Silva@example.com ')
    send()
    expect(await screen.findByText('Ese ya es el correo de tu cuenta.')).toBeTruthy()
    expect(h.svc.requestEmailChange).not.toHaveBeenCalled()
  })

  it('sends the link to the new address and says when the email changes', async () => {
    h.svc.requestEmailChange.mockResolvedValue(undefined)
    renderModal()
    typeEmail(` ${NEW} `)
    send()
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo nuevo' })).toBeTruthy()
    expect(h.svc.requestEmailChange).toHaveBeenCalledWith(NEW, 'Secreta1!')
    expect(h.remember).toHaveBeenCalledWith(NEW)
    expect(screen.getByText(/Tu correo cambia cuando lo abras; hasta entonces entras con/).textContent).toBe(
      `Te enviamos un enlace a ${NEW}. Tu correo cambia cuando lo abras; hasta entonces entras con ${OLD}.`,
    )
  })

  it('an address that already has an account reads exactly like a free one', async () => {
    h.svc.requestEmailChange.mockRejectedValue(fail('auth/email-already-in-use'))
    renderModal()
    typeEmail(NEW)
    send()
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo nuevo' })).toBeTruthy()
  })

  it('without the current password nothing is sent', async () => {
    renderModal()
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: NEW } })
    send()
    expect(await screen.findByText('Escribe tu contraseña.')).toBeTruthy()
    expect(h.svc.requestEmailChange).not.toHaveBeenCalled()
  })

  it('a wrong current password is refused on its field', async () => {
    h.svc.requestEmailChange.mockRejectedValueOnce(fail('auth/invalid-credential'))
    renderModal()
    typeEmail(NEW)
    send()
    expect(await screen.findByText('Esa no es tu contraseña actual.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Revisa tu correo nuevo' })).toBeNull()
  })

  it('CANCELAR closes without sending', () => {
    const { onClose } = renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalled()
    expect(h.svc.requestEmailChange).not.toHaveBeenCalled()
  })
})

describe('w-x-emailsent', () => {
  async function sent() {
    h.svc.requestEmailChange.mockResolvedValue(undefined)
    const r = renderModal()
    typeEmail(NEW)
    send()
    await screen.findByRole('heading', { name: 'Revisa tu correo nuevo' })
    return r
  }

  it('Reenviar sends the same address again and says so', async () => {
    await sent()
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar' }))
    await waitFor(() => expect(h.svc.requestEmailChange).toHaveBeenCalledTimes(2))
    expect(h.svc.requestEmailChange).toHaveBeenLastCalledWith(NEW, 'Secreta1!')
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Te enviamos otro enlace.', expect.anything()))
  })

  it('«¿Escribiste mal tu correo?» goes back to the field with what she typed', async () => {
    await sent()
    fireEvent.click(screen.getByRole('button', { name: '¿Escribiste mal tu correo?' }))
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe(NEW)
  })

  it('ENTENDIDO closes', async () => {
    const { onClose } = await sent()
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(onClose).toHaveBeenCalled()
  })
})
