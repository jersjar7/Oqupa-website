// @vitest-environment jsdom
// PUB-05: the Libro de Reclamaciones' team pages open only for the Reclamos
// area of people.ts. The lock is the server (every call checks the area and
// logs it); this keeps the page out of everyone else's way.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mockAuthState = { user: null as { email?: string } | null, isLoading: false, isInitialized: true }
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => mockAuthState }))
vi.mock('@/app/components/ui', () => ({ Spinner: () => <div data-testid="spinner" /> }))

import ReclamosGuard, { isReclamosEmail } from '../ReclamosGuard'
import { PEOPLE, emailsWith } from '@/app/features/access/people'

function renderAt(path = '/app/reclamos') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/reclamos" element={<ReclamosGuard><div data-testid="libro">Libro</div></ReclamosGuard>} />
        <Route path="/app" element={<div data-testid="panel">Mi panel</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ReclamosGuard', () => {
  beforeEach(() => {
    mockAuthState.user = null
    mockAuthState.isLoading = false
    mockAuthState.isInitialized = true
  })

  it('waits while sign-in is loading, showing nothing of the page', () => {
    mockAuthState.isInitialized = false
    renderAt()
    expect(screen.getByTestId('spinner')).toBeDefined()
    expect(screen.queryByTestId('libro')).toBeNull()
  })

  it('opens for someone with the Reclamos area', () => {
    mockAuthState.user = { email: 'admin@oqupa.com' }
    renderAt()
    expect(screen.getByTestId('libro')).toBeDefined()
  })

  it('is case-insensitive on the e-mail', () => {
    mockAuthState.user = { email: 'Admin@Oqupa.com' }
    renderAt()
    expect(screen.getByTestId('libro')).toBeDefined()
  })

  it.each([
    ['a teammate on Números and the dev board', 'sarahwalkerdev@gmail.com'],
    ['Branko (Ventas, not Reclamos)', 'bbarba@oqupa.com'],
    ['a team account with no page', 'jersondevs@gmail.com'],
    ['a stranger', 'someone@example.com'],
  ])('sends %s back to Mi panel', (_who, email) => {
    mockAuthState.user = { email }
    renderAt()
    expect(screen.queryByTestId('libro')).toBeNull()
    expect(screen.getByTestId('panel')).toBeDefined()
  })

  it('sends a signed-out visitor back too', () => {
    renderAt()
    expect(screen.queryByTestId('libro')).toBeNull()
  })

  it('reads the one access list: exactly the people with the reclamos area', () => {
    const allowed = PEOPLE.filter((p) => isReclamosEmail(p.email)).map((p) => p.email.toLowerCase()).sort()
    expect(allowed).toEqual(emailsWith('reclamos'))
    expect(allowed).toEqual(['admin@oqupa.com'])
  })
})
