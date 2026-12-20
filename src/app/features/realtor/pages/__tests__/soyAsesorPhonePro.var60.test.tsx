// @vitest-environment jsdom
// VAR-60 (m-w-agentapply) — Soy asesor on a phone: its own whole screen.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const { st, pro, submitMock, refreshUserMock, requestMock, submittedMock } = vi.hoisted(() => ({
  st: { soy: true as boolean | 'loading', join: false, user: null as unknown },
  pro: { on: true },
  submitMock: vi.fn(),
  refreshUserMock: vi.fn(),
  requestMock: vi.fn(),
  submittedMock: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'soyAsesor' ? st.soy : false),
  useCapabilitySwitch: (n: string) =>
    ['commandGateway', 'inmobiliarias', 'membershipJoin'].includes(n) ? st.join : false,
}))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => pro.on }))
vi.mock('@/lib/analytics', () => ({
  AnalyticsLogger: { realtorApplicationSubmitted: submittedMock, realtorApplicationStarted: vi.fn() },
}))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: { submitRealtorApplication: submitMock },
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  newIdempotencyKey: () => 'key-1',
  requestToJoin: requestMock,
}))
vi.mock('@/stores/authStore', () => {
  const useAuthStore = () => ({ user: st.user, refreshUser: refreshUserMock })
  useAuthStore.getState = () => ({ user: st.user })
  return { useAuthStore }
})
// jsdom has no <dialog>.showModal: the picker's shell is not under test.
vi.mock('@/app/components/ui/Modal', () => ({
  default: ({ isOpen, children, title }: { isOpen: boolean; children: React.ReactNode; title?: string }) =>
    isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null,
}))

import RealtorRegistrationPage from '../RealtorRegistrationPage'

const USER = {
  id: 'u1',
  name: 'Lucía Paz',
  email: 'lucia@example.com',
  isPhoneVerified: true,
  isVerifiedRealtor: false,
  realtorApplicationStatus: null,
  contactInfo: { whatsappPhoneNumber: '+51999888777' },
}

function renderPage() {
  return render(
    <MemoryRouter>
      <RealtorRegistrationPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  pro.on = true
  st.soy = true
  st.join = false
  st.user = USER
  submitMock.mockReset().mockResolvedValue(undefined)
  refreshUserMock.mockReset().mockResolvedValue(undefined)
})

describe('m-w-agentapply — Soy asesor with the phone shell', () => {
  it('its own top: ✕ and «Soy asesor»; the dashboard\'s bar and tabs step aside', () => {
    const { unmount } = renderPage()
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy()
    expect(screen.getByText('Soy asesor')).toBeTruthy()
    expect(document.documentElement.hasAttribute('data-phone-soyasesor')).toBe(true)
    unmount()
    expect(document.documentElement.hasAttribute('data-phone-soyasesor')).toBe(false)
  })
  it('the registry box carries the drawn label (never «agente»)', () => {
    renderPage()
    expect(screen.getByLabelText('N.º de registro (MVCS)')).toBeTruthy()
  })
  it('the send button is pinned at the bottom', () => {
    renderPage()
    const bar = screen.getByRole('button', { name: /Enviar solicitud/i }).closest('[data-phone-bar]')
    expect(bar).toBeTruthy()
  })
  it('switch off: the long label, no pinned bar, no ✕', () => {
    pro.on = false
    renderPage()
    expect(screen.getByLabelText(/Agente Inmobiliario/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull()
    expect(document.documentElement.hasAttribute('data-phone-soyasesor')).toBe(false)
  })
})
