// @vitest-environment jsdom
// ONB-02 — Ajustes · Cambiar contraseña (w-x-password) with the four rules
// from Crear cuenta, and the current password that does not match
// (w-x-password-wrong). The current password is proved first.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  svc: { changePasswordWithCurrent: vi.fn(), requestPasswordReset: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('sonner', () => ({ toast: h.toast }))

const { default: ChangePasswordModal } = await import('../ChangePasswordModal')

const fail = (code: string) => Object.assign(new Error(code), { code })
function renderModal() {
  const onClose = vi.fn()
  render(<ChangePasswordModal open email="carmen.silva@example.com" onClose={onClose} />)
  return { onClose }
}
const type = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } })
const save = () => screen.getByRole('button', { name: 'Guardar' })

beforeEach(() => {
  h.svc.changePasswordWithCurrent.mockReset()
  h.svc.requestPasswordReset.mockReset()
  h.toast.success.mockReset()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)

describe('w-x-password', () => {
  it('draws the window: two fields, the four rules, the forgot link, CANCELAR and GUARDAR', () => {
    renderModal()
    expect(screen.getByRole('heading', { name: 'Cambia tu contraseña' })).toBeTruthy()
    expect(screen.getByLabelText('Contraseña actual')).toBeTruthy()
    expect(screen.getByLabelText('Contraseña nueva')).toBeTruthy()
    for (const line of ['Al menos 8 caracteres', 'Una mayúscula y una minúscula', 'Un número', 'Un símbolo, como ! ? # o @']) {
      expect(screen.getByText(line)).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
  })

  it('GUARDAR stays off until the current is typed and the new meets every rule', () => {
    renderModal()
    expect(save().getAttribute('aria-disabled')).toBe("true")
    type('Contraseña nueva', 'Abcdefg1!')
    expect(save().getAttribute('aria-disabled')).toBe("true")
    type('Contraseña actual', 'Vieja123!')
    expect(save().getAttribute('aria-disabled')).toBe(null)
    type('Contraseña nueva', 'abcdefg1!')
    expect(save().getAttribute('aria-disabled')).toBe("true")
  })

  it('saves with the current password proved, then says so and closes', async () => {
    h.svc.changePasswordWithCurrent.mockResolvedValue(undefined)
    const { onClose } = renderModal()
    type('Contraseña actual', 'Vieja123!')
    type('Contraseña nueva', 'Abcdefg1!')
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(h.svc.changePasswordWithCurrent).toHaveBeenCalledWith('Vieja123!', 'Abcdefg1!')
    expect(h.toast.success).toHaveBeenCalledWith('Tu contraseña cambió.', expect.anything())
  })

  it('the same password again is refused on its field', async () => {
    renderModal()
    type('Contraseña actual', 'Abcdefg1!')
    type('Contraseña nueva', 'Abcdefg1!')
    fireEvent.click(save())
    expect(await screen.findByText('La nueva contraseña debe ser diferente.')).toBeTruthy()
    expect(h.svc.changePasswordWithCurrent).not.toHaveBeenCalled()
  })
})

describe('w-x-password-wrong', () => {
  it('a current password that does not match is said on its field', async () => {
    h.svc.changePasswordWithCurrent.mockRejectedValue(fail('auth/invalid-credential'))
    const { onClose } = renderModal()
    type('Contraseña actual', 'Mala1234!')
    type('Contraseña nueva', 'Abcdefg1!')
    fireEvent.click(save())
    expect(await screen.findByText('Esa no es tu contraseña actual.')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('¿Olvidaste tu contraseña?', () => {
  it('opens Olvidé mi contraseña with her address, and its neutral reply', async () => {
    h.svc.requestPasswordReset.mockResolvedValue(undefined)
    renderModal()
    fireEvent.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }))
    expect(screen.getByRole('heading', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('carmen.silva@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeTruthy()
    expect(h.svc.requestPasswordReset).toHaveBeenCalledWith('carmen.silva@example.com')
  })
})

// COV-07 — w-x-password-wrong (C80) as drawn: the line under Contraseña actual
// carries its (!); w-forgot-offline's line in this window is the same.
describe('COV-07 lines', () => {
  it('a current password that does not match: the red line with its (!), the rest as it was', async () => {
    h.svc.changePasswordWithCurrent.mockRejectedValue(fail('auth/invalid-credential'))
    renderModal()
    type('Contraseña actual', 'Vieja123!')
    type('Contraseña nueva', 'Abcdefg1!')
    fireEvent.click(save())
    const line = await screen.findByText('Esa no es tu contraseña actual.')
    expect(line.closest('[role="alert"]')?.querySelector('svg')).toBeTruthy()
    expect((screen.getByLabelText('Contraseña nueva') as HTMLInputElement).value).toBe('Abcdefg1!')
  })

  it('no connection: the same red line, under the form', async () => {
    h.svc.changePasswordWithCurrent.mockRejectedValue(fail('auth/network-request-failed'))
    renderModal()
    type('Contraseña actual', 'Vieja123!')
    type('Contraseña nueva', 'Abcdefg1!')
    fireEvent.click(save())
    const line = await screen.findByText('Error de conexión a internet. Verifica tu conexión e intenta de nuevo.')
    expect(line.closest('[role="alert"]')?.querySelector('svg')).toBeTruthy()
  })
})
