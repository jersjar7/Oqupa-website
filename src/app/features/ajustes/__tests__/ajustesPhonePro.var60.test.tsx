// @vitest-environment jsdom
// VAR-60 (m-w-settings) — Ajustes on a phone with the drawn shell.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { AccountContext } from '@/app/features/account/accountContext'

const h = vi.hoisted(() => ({
  sw: true as boolean | 'loading',
  photo: false,
  blocks: true,
  pro: true,
  ctx: { kind: 'person' } as AccountContext | null,
  titular: false as boolean | 'loading' | 'unknown',
  ready: true,
  auth: {
    firebaseUser: { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'password' }] } as unknown,
    user: {
      id: 'u1', name: 'Carmen Silva', email: 'carmen.silva@example.com', isPhoneVerified: true,
      contactInfo: { whatsappPhoneNumber: '+51900000101', countryCode: 'peru', preferredContactTimeSlot: 'anytime' },
    } as Record<string, unknown> | null,
    isLoading: false,
    isInitialized: true,
    refreshUser: vi.fn(async () => {}),
  },
  svc: {
    logout: vi.fn(),
    deleteAccount: vi.fn(),
    initializeRecaptcha: vi.fn(),
    cleanupRecaptcha: vi.fn(),
    sendPhoneVerificationCode: vi.fn(),
    verifyPhoneCode: vi.fn(),
    updateUserContactInfo: vi.fn(),
    markPhoneVerified: vi.fn(),
    linkedPhone: vi.fn(),
    accountGone: vi.fn(),
    confirmAppleBeforeDeletion: vi.fn(),
  },
  wa: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => h.pro }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/app/features/whatsapp/whatsappService', () => ({ loadStatus: h.wa }))
vi.mock('@/services/phoneStepFailures', () => ({ reportPhoneStepFailure: vi.fn(async () => {}) }))
vi.mock('@/app/features/entrar/webAccount', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/webAccount')>()),
  useWebAccountState: () => h.sw,
  useWebAccount: () => h.sw === true,
}))
vi.mock('@/app/features/account/accountContext', async (orig) => ({
  ...(await orig<typeof import('@/app/features/account/accountContext')>()),
  useAccountContext: () => ({ on: true, ctx: h.ctx, ready: h.ready }),
}))
vi.mock('../titular', () => ({ useIsTitular: () => h.titular }))
// The delete button waits for the titularExit switch to settle. Without this mock the test
// read the real switch document: it settled on the Mac (Firebase configured) and stayed
// 'loading' on the CI runner, so the button never enabled (2026-12-17).
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitchState: () => false,
  // PRO-12: the profilePhoto switch, off unless a test turns it on.
  useCapabilitySwitch: (n: string) => (n === 'profilePhoto' && h.photo) || (n === 'accountBlocks' && h.blocks),
}))

const { default: AjustesPage } = await import('../AjustesPage')

function renderAt(path = '/ajustes') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/ajustes" element={<AjustesPage />} />
        <Route path="*" element={<div />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  h.sw = true
  h.photo = false
  h.blocks = true
  h.pro = true
  h.ctx = { kind: 'person' }
  h.titular = false
  h.ready = true
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.wa.mockReset().mockResolvedValue({ available: true, state: 'not_connected', phoneDisplay: null, launch: null })
  h.toast.success.mockReset()
  h.toast.error.mockReset()
  h.svc.confirmAppleBeforeDeletion.mockResolvedValue({ proceed: true, revoked: false })
  h.auth.firebaseUser = { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'password' }] }
  h.auth.user = {
    id: 'u1', name: 'Carmen Silva', email: 'carmen.silva@example.com', isPhoneVerified: true,
    contactInfo: { whatsappPhoneNumber: '+51900000101', countryCode: 'peru', preferredContactTimeSlot: 'anytime' },
  }
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)


describe('m-w-settings — Ajustes with the phone shell', () => {
  it('its own header goes back to Tú; the title is Ajustes', () => {
    renderAt()
    const header = document.querySelector('[data-phone-pro-header]') as HTMLElement
    expect(within(header).getByRole('link', { name: 'Tú' }).getAttribute('href')).toBe('/app/profile')
    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeTruthy()
  })
  it('the account card says label, value and «Cambiar» on each row', () => {
    renderAt()
    const rows = screen.getByTestId('account-rows')
    expect(within(rows).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      'NombreCarmen SilvaCambiar',
      'Celular+51 900 *** 101Cambiar',
      'Correocarmen.silva@example.comCambiar',
      'Contraseña••••••••Cambiar',
    ])
  })
  it('the list of rows: Qué avisos y cuándo, Usuarios bloqueados', () => {
    renderAt()
    const list = screen.getByRole('navigation', { name: 'Ajustes' })
    expect(within(list).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Qué avisos y cuándo', '/app/notificaciones/ajustes'],
      ['Usuarios bloqueados', '/ajustes/bloqueados'],
    ])
  })
  it('Cerrar sesión and Eliminar cuenta stay, as quiet links', () => {
    renderAt()
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Eliminar cuenta' })).toBeTruthy()
  })
  it('switch off: the left menu with Cuenta, Pagos, Ayuda, as before', () => {
    h.pro = false
    renderAt()
    expect(document.querySelector('[data-phone-pro-header]')).toBeNull()
    expect(within(screen.getByRole('navigation', { name: 'Ajustes' })).getByRole('link', { name: 'Pagos' })).toBeTruthy()
  })
})
