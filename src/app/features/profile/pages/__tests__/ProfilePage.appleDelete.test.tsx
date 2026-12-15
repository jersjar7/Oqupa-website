// @vitest-environment jsdom
// ACC-17e — the older Mi perfil page also deletes accounts (the webAccount
// switch off): an Apple-signed-in account is asked by Apple again first, and
// closing Apple's window deletes nothing.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const svc = vi.hoisted(() => ({
  logout: vi.fn(), cleanupRecaptcha: vi.fn(), deleteAccount: vi.fn(async () => {}),
  confirmAppleBeforeDeletion: vi.fn(),
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({
    user: {
      id: 'u1', name: 'Ana Pérez', email: 'ana@example.com', isPhoneVerified: true, isIdentityVerified: false,
      isVerifiedRealtor: false, realtorApplicationStatus: null, createdAt: new Date('2026-01-01'),
      contactInfo: null,
    },
    refreshUser: vi.fn(async () => {}),
  }),
}))
vi.mock('@/services/authService', () => ({ authService: svc }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import ProfilePage from '../ProfilePage'

const CALM = 'No se eliminó tu cuenta. Para eliminarla, confirma con Apple que eres tú.'

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  svc.deleteAccount.mockClear()
  svc.confirmAppleBeforeDeletion.mockReset()
})

async function pressEliminar() {
  render(<MemoryRouter><ProfilePage /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
  const d = await screen.findByRole('dialog')
  fireEvent.click(within(d).getByRole('button', { name: 'Eliminar' }))
  return d
}

describe('ProfilePage — Apple before deletion (ACC-17e)', () => {
  it('Apple is asked first, then the account is deleted', async () => {
    svc.confirmAppleBeforeDeletion.mockResolvedValue({ proceed: true, revoked: true })
    await pressEliminar()
    await waitFor(() => expect(svc.deleteAccount).toHaveBeenCalledOnce())
    expect(svc.confirmAppleBeforeDeletion.mock.invocationCallOrder[0]!).toBeLessThan(svc.deleteAccount.mock.invocationCallOrder[0]!)
  })
  it('a cancelled Apple re-prompt deletes nothing and says so calmly', async () => {
    svc.confirmAppleBeforeDeletion.mockResolvedValue({ proceed: false, message: CALM })
    const d = await pressEliminar()
    expect((await within(d).findByRole('status')).textContent).toBe(CALM)
    expect(svc.deleteAccount).not.toHaveBeenCalled()
  })
  it('review #2/#3: after Apple stops it, «Eliminar sin confirmar con Apple» deletes without asking Apple', async () => {
    svc.confirmAppleBeforeDeletion.mockResolvedValueOnce({ proceed: false, message: CALM }).mockResolvedValueOnce({ proceed: true, revoked: false })
    const d = await pressEliminar()
    fireEvent.click(await within(d).findByRole('button', { name: 'Eliminar sin confirmar con Apple' }))
    await waitFor(() => expect(svc.deleteAccount).toHaveBeenCalledOnce())
    expect(svc.confirmAppleBeforeDeletion).toHaveBeenLastCalledWith({ skipApple: true })
  })
})
