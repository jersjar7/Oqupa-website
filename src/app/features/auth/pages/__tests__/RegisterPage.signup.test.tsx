// @vitest-environment jsdom
// ONB-03 — the old Crear cuenta page (/app/register) is replaced, behind
// webEmailSignUp: its address opens the drawn three steps in the Entrar
// window over the page she came from (or the map). Its old wording said
// whether an address had an account (ONB-02 review #5); the window never does.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  openEntrarAt: vi.fn(),
  returnUrl: null as string | null,
}))
vi.mock('@/app/features/entrar/emailSignUp', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignUp')>()),
  useEmailSignUp: () => h.on,
}))
vi.mock('@/app/features/entrar/entrarStore', () => ({
  useEntrarStore: { getState: () => ({ openEntrarAt: h.openEntrarAt }) },
}))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), consumeReturnUrl: () => h.returnUrl }))
vi.mock('@/services/authService', () => ({ authService: {} }))
vi.mock('@/app/features/listings/contactFunnel', () => ({ CONTACT_GATE_STEPS: {}, logContactMilestone: vi.fn(), pendingContactErrand: () => null }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({ createEmailAccount: vi.fn(), isProfileSaveFailure: () => false, refreshStoredProfile: vi.fn() }))

const { default: RegisterPage } = await import('../RegisterPage')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function renderRegister(state?: unknown, search = '') {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/app/register', search, state }]}>
      <Routes>
        <Route path="/app/register" element={<RegisterPage />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  h.on = true
  h.openEntrarAt.mockReset()
  h.returnUrl = null
})
afterEach(cleanup)

describe('/app/register with webEmailSignUp on', () => {
  it('opens step 1 in the window over the map, with the address handed over in the page state', () => {
    renderRegister({ email: 'carmen.silva@example.com' })
    expect(where()).toBe('/explorar')
    expect(h.openEntrarAt).toHaveBeenCalledWith({ view: 'signup', email: 'carmen.silva@example.com' })
    expect(screen.queryByText(/Ya existe una cuenta/)).toBeNull()
  })

  it('over the page she came from, when there is one', () => {
    h.returnUrl = '/property/p1'
    renderRegister()
    expect(where()).toBe('/property/p1')
    expect(h.openEntrarAt).toHaveBeenCalledWith({ view: 'signup', email: undefined })
  })

  it('an old ?email= link still fills the address', () => {
    renderRegister(undefined, '?email=carmen.silva%40example.com')
    expect(h.openEntrarAt).toHaveBeenCalledWith({ view: 'signup', email: 'carmen.silva@example.com' })
  })
})

describe('switch off', () => {
  it('the old page, as before', () => {
    h.on = false
    renderRegister()
    expect(screen.getByRole('heading', { name: 'Crea tu cuenta' })).toBeTruthy()
    expect(h.openEntrarAt).not.toHaveBeenCalled()
  })
})
