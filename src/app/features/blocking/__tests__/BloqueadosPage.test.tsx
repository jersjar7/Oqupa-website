// @vitest-environment jsdom
// BLK-01 (ADR-099 #4) — Ajustes · Usuarios bloqueados on the website, C66
// w-x-blocked («No ves sus propiedades en oqupa.com ni en la app.», each with
// DESBLOQUEAR) and C67 w-x-blocked-empty («No has bloqueado a nadie» and where
// one blocks). The same list as the app. Behind `accountBlocks`.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { BlockedOwnersState } from '../blockedOwnersStore'

const h = vi.hoisted(() => ({
  web: true as boolean | 'loading',
  blocks: true as boolean | 'loading',
  state: null as unknown as BlockedOwnersState,
  auth: {
    firebaseUser: { uid: 'ana', emailVerified: true } as unknown,
    user: { id: 'ana', name: 'Ana Torres', email: 'ana@example.com' } as Record<string, unknown> | null,
    isLoading: false,
    isInitialized: true,
  },
  unblock: vi.fn(async (_uid: string, _ownerId: string) => {}),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccountState: () => h.web, useWebAccount: () => h.web === true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'accountBlocks' ? h.blocks : false),
  useCapabilitySwitch: (n: string) => n === 'accountBlocks' && h.blocks === true,
}))
vi.mock('../blockedOwnersStore', async (orig) => ({
  ...(await orig<typeof import('../blockedOwnersStore')>()),
  useBlockedOwners: () => h.state,
}))
vi.mock('../blockedOwnersService', () => ({ blockedOwnersService: { unblock: h.unblock, block: vi.fn() } }))

const { default: BloqueadosPage } = await import('../BloqueadosPage')

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}
function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/ajustes/bloqueados']}>
      <Routes>
        <Route path="/ajustes/bloqueados" element={<BloqueadosPage />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

function listOf(owners: { ownerId: string; name?: string; photoKey?: string }[]): BlockedOwnersState {
  return { uid: 'ana', owners, ids: new Set(owners.map((o) => o.ownerId)), ready: true, failed: false }
}

beforeEach(() => {
  h.web = true
  h.blocks = true
  h.auth.firebaseUser = { uid: 'ana', emailVerified: true }
  h.auth.user = { id: 'ana', name: 'Ana Torres', email: 'ana@example.com' }
  h.state = listOf([
    { ownerId: 'u2', name: 'Pedro Vílchez' },
    { ownerId: 'u1', name: 'Ana Lucía Ruiz', photoKey: 'user-photos/u1/a.webp' },
  ])
  h.unblock.mockReset().mockResolvedValue(undefined)
  h.toast.success.mockReset()
  h.toast.error.mockReset()
})
afterEach(cleanup)

describe('the switch', () => {
  it('off: back to Ajustes', () => {
    h.blocks = false
    renderPage()
    expect(where()).toBe('/ajustes')
  })
  it('still reading: neither shows nor sends away', () => {
    h.blocks = 'loading'
    renderPage()
    expect(where()).toBe('/ajustes/bloqueados')
    expect(screen.queryByText('DESBLOQUEAR')).toBeNull()
  })
  it('signed out: the sign-in page', () => {
    h.auth.firebaseUser = null
    h.auth.user = null
    renderPage()
    expect(where()).toBe('/app/login')
  })
})

describe('C66: the list', () => {
  it('the approved words, each person by name with DESBLOQUEAR, the menu item lit', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeTruthy()
    expect(screen.getByText('No ves sus propiedades en oqupa.com ni en la app.')).toBeTruthy()
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((r) => within(r).getByText(/Ruiz|Vílchez/).textContent)).toEqual(['Ana Lucía Ruiz', 'Pedro Vílchez'])
    expect(screen.getAllByRole('button', { name: /DESBLOQUEAR/i })).toHaveLength(2)
    const nav = screen.getByRole('navigation', { name: 'Ajustes' })
    expect(within(nav).getByRole('link', { name: 'Usuarios bloqueados' }).getAttribute('aria-current')).toBe('page')
  })

  it('a block kept with no name says «Anunciante»', () => {
    h.state = listOf([{ ownerId: 'u9' }])
    renderPage()
    expect(screen.getByText('Anunciante')).toBeTruthy()
  })

  it('DESBLOQUEAR takes him off her account and says so', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear a Pedro Vílchez' }))
    await waitFor(() => expect(h.unblock).toHaveBeenCalledWith('ana', 'u2'))
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Usuario desbloqueado'))
  })

  it('a failed unblock says so, in Spanish', async () => {
    h.unblock.mockRejectedValueOnce(new Error('permission-denied'))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear a Pedro Vílchez' }))
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith('No pudimos desbloquear a este usuario. Vuelve a intentarlo.'))
  })
})

describe('C67: nobody blocked', () => {
  it('«No has bloqueado a nadie» and where one blocks', () => {
    h.state = listOf([])
    renderPage()
    expect(screen.getByText('No has bloqueado a nadie')).toBeTruthy()
    expect(screen.getByText('Si bloqueas a alguien desde una propiedad, aquí puedes desbloquearlo.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /DESBLOQUEAR/i })).toBeNull()
  })

  it('a failed read is never shown as «nobody blocked»', () => {
    h.state = { uid: 'ana', owners: [], ids: new Set(), ready: false, failed: true }
    renderPage()
    expect(screen.queryByText('No has bloqueado a nadie')).toBeNull()
    expect(screen.getByText('Sin conexión. Revisa tu internet y vuelve a intentarlo.')).toBeTruthy()
  })
})
