// @vitest-environment jsdom
/**
 * PUB-11: "Confirma tu correo en Oqupa" links to oqupa.com/confirmar. That
 * address is the same link page, fixed to confirming an email: it applies
 * Firebase's verification code exactly as /app/auth/set-password does with
 * mode=verifyEmail, and never offers a password form whatever the address
 * says.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mockAuthService = vi.hoisted(() => ({
  verifySetPasswordCode: vi.fn(),
  confirmSetPassword: vi.fn(),
  checkEmailVerificationCode: vi.fn(),
  applyEmailVerificationCode: vi.fn(),
}))
vi.mock('@/services/authService', () => ({ authService: mockAuthService }))

import SetPasswordPage from '../SetPasswordPage'

function renderConfirmar(search: string) {
  return render(
    <MemoryRouter initialEntries={[`/confirmar${search}`]}>
      <Routes>
        <Route path="/confirmar" element={<SetPasswordPage mode="verifyEmail" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAuthService.checkEmailVerificationCode.mockResolvedValue('carmen@example.com')
  mockAuthService.applyEmailVerificationCode.mockResolvedValue(undefined)
})

describe('/confirmar', () => {
  it('applies the verification code and shows the confirmed address', async () => {
    renderConfirmar('?mode=verifyEmail&oobCode=ABC')
    await waitFor(() => expect(screen.getByText(/correo verificado/i)).toBeDefined())
    expect(mockAuthService.applyEmailVerificationCode).toHaveBeenCalledWith('ABC')
    expect(screen.getByText('carmen@example.com')).toBeDefined()
  })

  it('confirms even when the address lost its mode, and never treats the code as a password reset', async () => {
    renderConfirmar('?oobCode=ABC')
    await waitFor(() => expect(screen.getByText(/correo verificado/i)).toBeDefined())
    renderConfirmar('?mode=resetPassword&oobCode=ABC')
    await waitFor(() => expect(mockAuthService.applyEmailVerificationCode).toHaveBeenCalledTimes(2))
    expect(mockAuthService.verifySetPasswordCode).not.toHaveBeenCalled()
  })

  it('an expired link says so', async () => {
    mockAuthService.checkEmailVerificationCode.mockRejectedValue(new Error('expired'))
    renderConfirmar('?mode=verifyEmail&oobCode=OLD')
    await waitFor(() => expect(screen.getByText(/enlace de verificación expiró/i)).toBeDefined())
  })

  it('the website routes /confirmar to this page, fixed to verifyEmail', () => {
    const app = readFileSync(resolve(__dirname, '../../../../../App.tsx'), 'utf8')
    expect(app).toMatch(/<Route path="\/confirmar" element={<SetPasswordPage mode="verifyEmail" \/>} \/>/)
  })
})
