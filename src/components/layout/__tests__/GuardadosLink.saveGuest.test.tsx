// @vitest-environment jsdom
// ONB-02b (switch webSaveGuest): any account saves in Guardados (C61, C62), so
// the header heart and /guardados take an account that is not finished yet to
// the account's Guardados too — never to a list kept in the browser.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  auth: { firebaseUser: null as unknown, user: null as unknown },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: typeof h.auth) => unknown) => sel(h.auth) }))
vi.mock('@/app/features/saveGuest/saveGuest', () => ({ useSaveGuest: () => h.on }))
vi.mock('@/hooks/useListListings', () => ({ useListListings: () => ({ items: [], isLoading: false, missingIds: [], failedIds: [], retry: () => {} }) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/components/explore/list/ListingListCard', () => ({ default: () => null }))
vi.mock('@/app/components/shell/ShellSkeletons', () => ({ ListSkeleton: () => null }))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneShellSwitch: () => false }))

const { default: GuardadosLink } = await import('../GuardadosLink')
const { default: GuardadosPage } = await import('@/pages/GuardadosPage')

beforeEach(() => {
  h.on = true
  h.auth.firebaseUser = { uid: 'u', emailVerified: false }
  h.auth.user = { name: 'Ana' }
})

describe('an account not finished yet', () => {
  it('switch on: the header heart goes to the account’s Guardados', () => {
    render(<MemoryRouter><GuardadosLink /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Guardados' }).getAttribute('href')).toBe('/app/lists')
  })
  it('switch on: /guardados sends it to the account’s Guardados', () => {
    render(
      <MemoryRouter initialEntries={['/guardados']}>
        <Routes>
          <Route path="/guardados" element={<GuardadosPage />} />
          <Route path="/app/lists" element={<p>account-guardados</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('account-guardados')).toBeTruthy()
  })
  it('switch off: as before (no heart until something is saved in the browser)', () => {
    h.on = false
    render(<MemoryRouter><GuardadosLink /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: 'Guardados' })).toBeNull()
  })
})
