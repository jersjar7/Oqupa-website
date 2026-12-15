// @vitest-environment jsdom
// DISC-11 in the top bar: "Entrar" opens the window over this page; the avatar
// menu holds Ajustes (with its left menu), the two doors into business, and
// Cerrar sesión back to the map. Switch off: exactly as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import type { AccountContext } from '@/app/features/account/accountContext'

const h = vi.hoisted(() => ({
  web: true,
  inm: false,
  ctx: { kind: 'person' } as AccountContext | null,
  auth: {
    firebaseUser: { uid: 'u1' } as { uid: string } | null,
    user: { name: 'Carla Zapata', isVerifiedRealtor: false } as { name?: string; isVerifiedRealtor?: boolean } | null,
    isInitialized: true,
  },
  logout: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: typeof h.auth) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/services/authService', () => ({ authService: { logout: h.logout } }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/hooks/useMobileMenu', () => ({
  useMobileMenu: () => ({ isOpen: false, toggle: vi.fn(), close: vi.fn(), menuRef: { current: null }, toggleRef: { current: null } }),
}))
vi.mock('@/assets/images/Oqupa_FullLogo_multicolor.webp', () => ({ default: 'logo.webp' }))
vi.mock('@/app/features/notifications/notificationsService', () => ({
  watchNotifications: () => () => {}, markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn(),
}))
vi.mock('@/app/features/account/accountContext', async (orig) => ({
  ...(await orig<typeof import('@/app/features/account/accountContext')>()),
  useAccountContext: () => ({ on: h.inm, ctx: h.inm ? h.ctx : null }),
}))
vi.mock('@/app/features/entrar/webAccount', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/webAccount')>()),
  useWebAccount: () => h.web,
}))

const { default: Header } = await import('@/components/layout/Header')
const { useEntrarStore } = await import('@/app/features/entrar/entrarStore')

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}
function renderHeader() {
  return render(<MemoryRouter initialEntries={['/property/abc']}><Header variant="minimal" /><Where /></MemoryRouter>)
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  h.web = true
  h.inm = false
  h.ctx = { kind: 'person' }
  h.auth.firebaseUser = { uid: 'u1' }
  h.auth.user = { name: 'Carla Zapata', isVerifiedRealtor: false }
  h.logout.mockReset()
  h.toast.success.mockReset()
  useEntrarStore.getState().closeEntrar()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)

describe('signed out', () => {
  beforeEach(() => { h.auth.firebaseUser = null; h.auth.user = null })
  it('Entrar opens the window over this page; the address does not change', () => {
    renderHeader()
    expect(screen.queryByRole('link', { name: /Iniciar sesión/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(useEntrarStore.getState().isOpen).toBe(true)
    expect(where()).toBe('/property/abc')
  })
  it('switch off: Iniciar sesión goes to the sign-in page, as before', () => {
    h.web = false
    renderHeader()
    expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull()
    expect(screen.getByRole('link', { name: /Iniciar sesión/i }).getAttribute('href')).toBe('/app/login')
  })
})

describe('the avatar menu', () => {
  function openMenu() {
    fireEvent.click(screen.getByRole('button', { name: 'Menú de Carla Zapata' }))
    return screen.getByRole('menu')
  }
  it('a buyer: Ajustes goes to the new page, and both doors show', () => {
    renderHeader()
    const menu = openMenu()
    expect(within(menu).getByText('¿Trabajas en bienes raíces?')).toBeTruthy()
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Soy asesor/ }))
    expect(where()).toBe('/app/realtor-registration')
    fireEvent.click(within(openMenu()).getByRole('menuitem', { name: /Oqupa Negocio para inmobiliarias/ }))
    expect(where()).toBe('/app/inmobiliaria/crear')
    fireEvent.click(within(openMenu()).getByRole('menuitem', { name: /Ajustes/ }))
    expect(where()).toBe('/ajustes')
  })
  it('a verified asesor: only Oqupa Negocio', () => {
    h.auth.user = { name: 'Carla Zapata', isVerifiedRealtor: true }
    renderHeader()
    const menu = openMenu()
    expect(within(menu).queryByRole('menuitem', { name: /Soy asesor/ })).toBeNull()
    expect(within(menu).getByRole('menuitem', { name: /Oqupa Negocio/ })).toBeTruthy()
  })
  it('a member of an inmobiliaria: no doors', () => {
    h.inm = true
    h.ctx = { kind: 'member', inmId: 'sol', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    renderHeader()
    const menu = openMenu()
    expect(within(menu).queryByText('¿Trabajas en bienes raíces?')).toBeNull()
  })
  it('Cerrar sesión: asks, then the map with “Cerraste sesión”', async () => {
    h.logout.mockResolvedValue(undefined)
    renderHeader()
    fireEvent.click(within(openMenu()).getByRole('menuitem', { name: /Cerrar sesión/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, cerrar sesión' }))
    await waitFor(() => expect(where()).toBe('/explorar'))
    expect(h.toast.success).toHaveBeenCalledWith('Cerraste sesión', expect.anything())
  })
  it('switch off (and no inmobiliarias): the old menu, Ajustes nowhere new', () => {
    h.web = false
    renderHeader()
    expect(screen.queryByRole('button', { name: 'Menú de Carla Zapata' })).toBeNull()
  })
})

describe('review round 1', () => {
  it('L6: inmobiliarias on but her membership not read yet: no doors until it is known', () => {
    h.inm = true
    h.ctx = null
    renderHeader()
    fireEvent.click(screen.getByRole('button', { name: 'Menú de Carla Zapata' }))
    expect(within(screen.getByRole('menu')).queryByText('¿Trabajas en bienes raíces?')).toBeNull()
  })
})

describe('design review round 1 (concept C2)', () => {
  it('a person with a confirmed phone reads "Celular confirmado" under her name', () => {
    h.auth.user = { name: 'Carla Zapata', isVerifiedRealtor: false, isPhoneVerified: true } as typeof h.auth.user
    renderHeader()
    fireEvent.click(screen.getByRole('button', { name: 'Menú de Carla Zapata' }))
    expect(within(screen.getByRole('menu')).getByText('Celular confirmado')).toBeTruthy()
  })
  it('switch off: no such line', () => {
    h.web = false
    h.inm = true
    h.auth.user = { name: 'Carla Zapata', isVerifiedRealtor: false, isPhoneVerified: true } as typeof h.auth.user
    renderHeader()
    fireEvent.click(screen.getByRole('button', { name: 'Menú de Carla Zapata' }))
    expect(within(screen.getByRole('menu')).queryByText('Celular confirmado')).toBeNull()
  })
})
