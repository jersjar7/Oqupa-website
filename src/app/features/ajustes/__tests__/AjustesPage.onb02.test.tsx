// @vitest-environment jsdom
// ONB-02 — with webEmailSignIn on, Ajustes changes the email and the password
// in their own windows (w-x-emailchange, w-x-password) instead of sending her
// to Mi perfil. An account with no password (Google or Apple only) has its
// email from that provider: no Cambiar on Correo, no Contraseña row.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  auth: {
    firebaseUser: { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'password' }] } as unknown,
    user: { id: 'u1', name: 'Carmen Silva', email: 'carmen.silva@example.com', isPhoneVerified: false } as Record<string, unknown> | null,
    isLoading: false,
    isInitialized: true,
    refreshUser: vi.fn(async () => {}),
  },
  svc: {
    initializeRecaptcha: vi.fn(), cleanupRecaptcha: vi.fn(), linkedPhone: vi.fn(() => null),
    requestEmailChange: vi.fn(), changePasswordWithCurrent: vi.fn(), requestPasswordReset: vi.fn(),
  },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/app/features/entrar/webAccount', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/webAccount')>()),
  useWebAccountState: () => true,
  useWebAccount: () => true,
}))
vi.mock('@/app/features/entrar/emailSignIn', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignIn')>()),
  useEmailSignIn: () => h.on,
}))
vi.mock('@/app/features/account/accountContext', async (orig) => ({
  ...(await orig<typeof import('@/app/features/account/accountContext')>()),
  useAccountContext: () => ({ on: true, ctx: { kind: 'person' }, ready: true }),
}))
vi.mock('../titular', () => ({ useIsTitular: () => false }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitchState: () => false,
  useCapabilitySwitch: () => false,
}))

const { default: AjustesPage } = await import('../AjustesPage')

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/ajustes']}>
      <Routes>
        <Route path="/ajustes" element={<AjustesPage />} />
        <Route path="*" element={<div data-testid="elsewhere" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  h.on = true
  h.auth.firebaseUser = { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'password' }] }
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)

describe('Ajustes with webEmailSignIn', () => {
  it('Cambiar correo opens «Tu nuevo correo» over Ajustes', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar correo' }))
    expect(screen.getByRole('heading', { name: 'Tu nuevo correo' })).toBeTruthy()
    expect(screen.queryByTestId('elsewhere')).toBeNull()
  })

  it('Cambiar contraseña opens «Cambia tu contraseña» over Ajustes', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('heading', { name: 'Cambia tu contraseña' })).toBeTruthy()
  })

  it('a Google-only account has no Cambiar on its email and no password row', () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'google.com' }] }
    renderPage()
    expect(screen.getByText('carmen.silva@example.com')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cambiar correo' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Cambiar correo' })).toBeNull()
    expect(screen.queryByText('Contraseña')).toBeNull()
  })

  it('switch off: both still lead to Mi perfil', () => {
    h.on = false
    renderPage()
    expect(screen.getByRole('link', { name: 'Cambiar correo' }).getAttribute('href')).toBe('/app/profile')
    expect(screen.getByRole('link', { name: 'Cambiar contraseña' }).getAttribute('href')).toBe('/app/profile')
  })
})
