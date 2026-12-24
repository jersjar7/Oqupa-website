// @vitest-environment jsdom
// VAR-04 — a protected link at phone width, signed out, goes to /entrar and
// comes back (the gate: /publicar → /entrar → /publicar). Off, or on a
// computer, the guard is what it always was.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({ on: true as boolean | 'loading', phone: true }))
const auth = { firebaseUser: null as unknown, isLoading: false, isInitialized: true }
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => auth }))
vi.mock('@/app/components/ui', () => ({ Spinner: () => <div data-testid="spinner" /> }))
vi.mock('@/app/features/phoneAccount/phoneAccount', async (orig) => ({
  ...(await orig<typeof import('@/app/features/phoneAccount/phoneAccount')>()),
  usePhoneAccount: () => h.on === true,
  usePhoneAccountState: () => h.on,
}))
vi.mock('@/app/components/shell/phoneShell', async (orig) => ({
  ...(await orig<typeof import('@/app/components/shell/phoneShell')>()),
  usePhoneWidth: () => h.phone,
}))

import AuthGuard from '../AuthGuard'

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/listings/new" element={<AuthGuard><div>protected</div></AuthGuard>} />
        <Route path="/autorizacion/:id" element={<AuthGuard><div>protected</div></AuthGuard>} />
        <Route path="/app/verify" element={<AuthGuard><div>verify</div></AuthGuard>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => { h.on = true; h.phone = true; auth.firebaseUser = null })

describe('AuthGuard with phoneAccount', () => {
  it('sends a signed-out phone to /entrar with the way back', () => {
    renderAt('/app/listings/new?x=1')
    expect(screen.getByTestId('where').textContent).toBe('/entrar?volver=%2Fapp%2Flistings%2Fnew%3Fx%3D1')
  })
  it('keeps the old sign-in page on a computer', () => {
    h.phone = false
    renderAt('/app/listings/new')
    expect(screen.getByTestId('where').textContent).toBe('/app/login')
  })
  it('keeps the old sign-in page while the switch is off', () => {
    h.on = false
    renderAt('/app/listings/new')
    expect(screen.getByTestId('where').textContent).toBe('/app/login')
  })
  it('waits for the switch before deciding, then goes to /entrar (QA 2026-12-23)', () => {
    h.on = 'loading'
    const view = renderAt('/app/listings/new?x=1')
    expect(screen.getByTestId('spinner')).toBeTruthy()
    expect(screen.queryByTestId('where')).toBeNull()
    h.on = true
    view.unmount()
    renderAt('/app/listings/new?x=1')
    expect(screen.getByTestId('where').textContent).toBe('/entrar?volver=%2Fapp%2Flistings%2Fnew%3Fx%3D1')
  })
  it('sends a non-/app protected link the same way back', () => {
    renderAt('/autorizacion/abc?t=1')
    expect(screen.getByTestId('where').textContent).toBe('/entrar?volver=%2Fautorizacion%2Fabc%3Ft%3D1')
  })
  it('lets a signed-in account through', () => {
    auth.firebaseUser = { uid: 'u' }
    renderAt('/app/listings/new')
    expect(screen.getByText('protected')).toBeTruthy()
  })
})
