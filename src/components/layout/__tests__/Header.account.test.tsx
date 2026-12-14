// @vitest-environment jsdom
// NEG-13 (ADR-086): no account switcher. In the top bar, "Negocio" for
// asesores and members only; the avatar menu holds the person's own things
// (Guardados, Pagos, Ajustes, Ayuda) and never offers another account. Behind
// the `inmobiliarias` switch: off, the header is exactly as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { AccountContext } from '@/app/features/account/accountContext'

const st = vi.hoisted(() => ({
  on: true,
  ctx: null as AccountContext | null,
}))
const mockAuth = {
  firebaseUser: { uid: 'u1' } as { uid: string } | null,
  user: { name: 'Carla Zapata', isVerifiedRealtor: false } as { name?: string; isVerifiedRealtor?: boolean } | null,
  isInitialized: true,
}
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: typeof mockAuth) => unknown) => (sel ? sel(mockAuth) : mockAuth) }))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn() } }))
vi.mock('@/hooks/useMobileMenu', () => ({
  useMobileMenu: () => ({ isOpen: true, toggle: vi.fn(), close: vi.fn(), menuRef: { current: null }, toggleRef: { current: null } }),
}))
vi.mock('@/assets/images/Oqupa_FullLogo_multicolor.webp', () => ({ default: 'logo.webp' }))
vi.mock('@/app/features/notifications/notificationsService', () => ({
  watchNotifications: () => () => {}, markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn(),
}))
vi.mock('@/app/features/account/accountContext', async (orig) => ({
  ...(await orig<typeof import('@/app/features/account/accountContext')>()),
  useAccountContext: () => ({ on: st.on, ctx: st.on ? st.ctx : null }),
}))

const { default: Header } = await import('@/components/layout/Header')

const MEMBER: AccountContext = { kind: 'member', inmId: 'sol1', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }

function renderHeader(variant: 'full' | 'minimal' = 'full') {
  return render(<MemoryRouter initialEntries={['/explorar']}><Header variant={variant} /></MemoryRouter>)
}
const negocioLinks = () => screen.queryAllByRole('link', { name: /^Negocio$/i })

afterEach(cleanup)
beforeEach(() => { st.on = true; st.ctx = { kind: 'person' } })

describe('Negocio in the top bar', () => {
  it('a member sees Negocio, to her panel', () => {
    st.ctx = MEMBER
    renderHeader()
    expect(negocioLinks().length).toBeGreaterThan(0)
    negocioLinks().forEach((l) => expect(l.getAttribute('href')).toBe('/app'))
  })
  it('an independent asesor sees Negocio', () => {
    st.ctx = { kind: 'independent' }
    renderHeader()
    expect(negocioLinks().length).toBeGreaterThan(0)
  })
  it('a buyer sees no Negocio', () => {
    renderHeader()
    expect(negocioLinks()).toEqual([])
    expect(screen.queryByText(/^Negocio$/i)).toBeNull()
  })
  it('the property-page header has it too (wherever the avatar menu shows)', () => {
    st.ctx = MEMBER
    renderHeader('minimal')
    expect(negocioLinks().length).toBe(1)
  })
  it('switch off: no Negocio, whatever the person is', () => {
    st.on = false
    st.ctx = MEMBER
    renderHeader()
    expect(negocioLinks()).toEqual([])
  })
})

describe('the avatar menu', () => {
  function openMenu() {
    fireEvent.click(screen.getByRole('button', { name: 'Menú de Carla Zapata' }))
    return screen.getByRole('menu')
  }

  it('reaches Guardados, Pagos, Ajustes and Ayuda, then Cerrar sesión', () => {
    st.ctx = MEMBER
    renderHeader()
    const menu = openMenu()
    const items = within(menu).getAllByRole('menuitem').map((i) => i.textContent)
    expect(items).toEqual(['Guardados', 'Pagos', 'Ajustes', 'Ayuda', 'Cerrar sesión'])
    expect(menu.textContent).toContain('Administrador de Sol del Norte')
  })

  it('a buyer has Mi panel first, then her own things', () => {
    renderHeader()
    const items = within(openMenu()).getAllByRole('menuitem').map((i) => i.textContent)
    expect(items).toEqual(['Mi panel', 'Guardados', 'Pagos', 'Ajustes', 'Ayuda', 'Cerrar sesión'])
  })

  it('never offers another account', () => {
    st.ctx = MEMBER
    renderHeader()
    const menu = openMenu()
    expect(within(menu).queryAllByRole('menuitemradio')).toEqual([])
    expect(menu.textContent).not.toMatch(/Trabajas como|Cambiar|Personal|Crear otra inmobiliaria/)
  })

  it('each item goes to its page', () => {
    st.ctx = MEMBER
    renderHeader()
    // The links in the phone menu carry the same addresses.
    const hrefs = (name: string) => screen.getAllByRole('link', { name }).map((l) => l.getAttribute('href'))
    expect(hrefs('Guardados')).toContain('/app/lists')
    expect(hrefs('Pagos')).toContain('/app/payments')
    expect(hrefs('Ajustes')).toContain('/app/profile')
    expect(hrefs('Ayuda')).toContain('/app/ayuda')
  })

  it('switch off: the old menu (Mi panel, Ayuda, Cerrar sesión)', () => {
    st.on = false
    renderHeader()
    expect(screen.queryByRole('button', { name: 'Menú de Carla Zapata' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Pagos' })).toBeNull()
  })
})
