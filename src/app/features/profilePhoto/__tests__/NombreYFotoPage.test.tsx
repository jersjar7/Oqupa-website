// @vitest-environment jsdom
// PRO-12 — Ajustes · Nombre y foto (C67) behind `profilePhoto` (and
// `webAccount`, which owns Ajustes). Off: back where it was, nothing new.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  photo: true as boolean | 'loading',
  web: true as boolean | 'loading',
  auth: {
    firebaseUser: { uid: 'u1', emailVerified: true } as unknown,
    user: { id: 'u1', name: 'Carmen Silva', email: 'c@example.com', photoKey: 'user-photos/u1/1.webp', photoUrl: 'https://old.example/p.jpg' } as Record<string, unknown> | null,
    isLoading: false,
    isInitialized: true,
    setUser: vi.fn(),
  },
  editorProps: null as Record<string, unknown> | null,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: Object.assign(() => h.auth, { getState: () => h.auth }),
}))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccountState: () => h.web }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => n === 'profilePhoto' && h.photo === true,
  useCapabilitySwitchState: (n: string) => (n === 'profilePhoto' ? h.photo : false),
}))
vi.mock('../profilePhotoService', () => ({ createProfilePhotoGateway: (uid: string) => ({ uid }) }))
vi.mock('../ProfilePhotoEditor', () => ({
  default: (p: Record<string, unknown>) => { h.editorProps = p; return <div data-testid="editor" /> },
}))

const { default: NombreYFotoPage } = await import('../NombreYFotoPage')

function Where() { return <div data-testid="where">{useLocation().pathname}</div> }
function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/ajustes/nombre-y-foto']}>
      <Routes>
        <Route path="/ajustes/nombre-y-foto" element={<NombreYFotoPage />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  h.photo = true
  h.web = true
  h.auth.user = { id: 'u1', name: 'Carmen Silva', email: 'c@example.com', photoKey: 'user-photos/u1/1.webp', photoUrl: 'https://old.example/p.jpg' }
  h.auth.setUser.mockClear()
  h.editorProps = null
})
afterEach(cleanup)

describe('NombreYFotoPage', () => {
  it('shows «Nombre y foto» under Ajustes, with ← Cuenta and the photo row', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Nombre y foto' })).toBeTruthy()
    // ← Cuenta, and Cuenta lit in the side menu: both go to Ajustes.
    const links = screen.getAllByRole('link', { name: /Cuenta/ })
    expect(links).toHaveLength(2)
    links.forEach((l) => expect(l.getAttribute('href')).toBe('/ajustes'))
    expect(links.some((l) => l.className.includes('bg-green-soft'))).toBe(true)
    expect(screen.getByTestId('editor')).toBeTruthy()
    // The key the app saves comes before the old photoUrl.
    expect(h.editorProps?.photoKey).toBe('user-photos/u1/1.webp')
    expect(h.editorProps?.gateway).toEqual({ uid: 'u1' })
  })

  it('switch off: back to Ajustes, nothing new', () => {
    h.photo = false
    renderPage()
    expect(screen.getByTestId('where').textContent).toBe('/ajustes')
    expect(screen.queryByTestId('editor')).toBeNull()
  })

  it('without the website account: Mi perfil, as before', () => {
    h.web = false
    renderPage()
    expect(screen.getByTestId('where').textContent).toBe('/app/profile')
  })

  it('waits for the switches before showing or sending away', () => {
    h.photo = 'loading'
    renderPage()
    expect(screen.getByTestId('where').textContent).toBe('/ajustes/nombre-y-foto')
    expect(screen.queryByTestId('editor')).toBeNull()
  })

  it('a saved photo reaches the header at once; a removed one takes the old photoUrl too', () => {
    renderPage()
    const onSaved = h.editorProps?.onSaved as (k: string | null) => void
    onSaved('user-photos/u1/2.webp')
    expect(h.auth.setUser).toHaveBeenLastCalledWith(expect.objectContaining({ photoKey: 'user-photos/u1/2.webp' }))
    onSaved(null)
    const last = h.auth.setUser.mock.calls[h.auth.setUser.mock.calls.length - 1]![0] as Record<string, unknown>
    expect(last.photoKey).toBeUndefined()
    expect(last.photoUrl).toBeUndefined()
  })
})
