// @vitest-environment jsdom
// VAR-04 (m-w-emailok-ios): the confirmation link opened on an iPhone after the
// account was made in the app says «Vuelve a la app», ABRIR LA APP, and
// «Seguir en la web». Anywhere else, or with the switch off, it is the page it
// always was.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ on: true, phone: true, platform: 'ios' as 'ios' | 'android' | 'desktop' }))
const svc = vi.hoisted(() => ({
  checkEmailVerificationCode: vi.fn(),
  applyEmailVerificationCode: vi.fn(),
}))
vi.mock('@/services/authService', () => ({ authService: svc, ...svc }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ firebaseUser: null, user: null, refreshFirebaseUser: vi.fn() }) }))
vi.mock('@/app/features/phoneAccount/phoneAccount', () => ({ usePhoneAccount: () => h.on }))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => h.phone }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), getPlatform: () => h.platform }))

import EmailConfirmedFlow from '../EmailConfirmedFlow'

beforeEach(() => {
  h.on = true; h.phone = true; h.platform = 'ios'
  svc.checkEmailVerificationCode.mockResolvedValue('carmen@example.com')
  svc.applyEmailVerificationCode.mockResolvedValue(undefined)
})
const show = () => render(<MemoryRouter><EmailConfirmedFlow oobCode="ABC" /></MemoryRouter>)

describe('Correo confirmado on an iPhone', () => {
  it('offers ABRIR LA APP and «Seguir en la web»', async () => {
    show()
    const open = await screen.findByRole('link', { name: 'Abrir la app' })
    expect(open.getAttribute('href')).toMatch(/apps\.apple\.com/)
    expect(screen.getByRole('button', { name: 'Seguir en la web' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ir al mapa' })).toBeNull()
  })
  it('is the old page on Android', async () => {
    h.platform = 'android'
    show()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ir al mapa' })).toBeTruthy())
    expect(screen.queryByRole('link', { name: 'Abrir la app' })).toBeNull()
  })
  it('is the old page with the switch off', async () => {
    h.on = false
    show()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ir al mapa' })).toBeTruthy())
  })
})
