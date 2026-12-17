// @vitest-environment jsdom
// ONB-02: «Crear mi cuenta con este correo» hands the typed address to Crear
// cuenta in the page's state, never in the address bar (which analytics read).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/services/authService', () => ({ authService: {} }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: () => ({ refreshUser: () => Promise.resolve(), ensureProfile: () => Promise.resolve() }) },
}))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { signedIn: 'signed_in' }, pendingContactErrand: () => null, logContactMilestone: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const { default: RegisterPage } = await import('../RegisterPage')
afterEach(cleanup)

describe('RegisterPage hand-over', () => {
  it('opens the email form with the address from the page state', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/app/register', state: { email: 'carmen.silva@example.com' } }]}>
        <RegisterPage />
      </MemoryRouter>,
    )
    expect((screen.getByLabelText('Correo electrónico') as HTMLInputElement).value).toBe('carmen.silva@example.com')
  })
})
