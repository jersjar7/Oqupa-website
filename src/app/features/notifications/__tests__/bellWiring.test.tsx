// @vitest-environment jsdom
//
// DISC-19 — where the bell lives: the public header (beside the Guardados
// heart, on the computer and on the phone) and the /app top bar, for a
// signed-in person only; and the two routes it leads to.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { serviceMock, feed } from './fakeFeed'

const mockAuth = vi.hoisted(() => ({
  firebaseUser: null as { uid: string; emailVerified?: boolean } | null,
  user: null as Record<string, unknown> | null,
  isInitialized: true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(mockAuth) : mockAuth) }))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn() } }))
vi.mock('@/hooks/useMobileMenu', () => ({
  useMobileMenu: () => ({ isOpen: false, toggle: vi.fn(), close: vi.fn(), menuRef: { current: null }, toggleRef: { current: null } }),
}))
vi.mock('@/assets/images/Oqupa_FullLogo_multicolor.webp', () => ({ default: 'logo.webp' }))
vi.mock('../notificationsService', () => serviceMock())

const { default: Header } = await import('@/components/layout/Header')
const { default: Topbar } = await import('@/app/components/shell/Topbar')
const { ViewAsProvider } = await import('@/app/components/shell/viewAsContext')
const { useNotificationsStore } = await import('../notificationsStore')

const bells = () => screen.queryAllByRole('button', { name: /^Notificaciones/ })
const caps = { isAdmin: false, isRealtor: false, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }

beforeEach(() => {
  feed.listeners.length = 0
  useNotificationsStore.getState().reset()
  mockAuth.firebaseUser = null
  mockAuth.user = null
})
afterEach(cleanup)

describe('the bell in the headers', () => {
  it('public header, signed in: a bell on the computer row and one beside the heart on the phone', () => {
    mockAuth.firebaseUser = { uid: 'u1', emailVerified: true }
    mockAuth.user = { id: 'u1', name: 'Ana' }
    render(<MemoryRouter><Header variant="full" /></MemoryRouter>)
    expect(bells()).toHaveLength(2)
    expect(feed.listeners).toHaveLength(1)
  })
  it('public header, minimal (property pages), signed in: the bell', () => {
    mockAuth.firebaseUser = { uid: 'u1' }
    mockAuth.user = { id: 'u1', name: 'Ana' }
    render(<MemoryRouter><Header variant="minimal" /></MemoryRouter>)
    expect(bells()).toHaveLength(1)
  })
  it('public header, signed out: no bell', () => {
    render(<MemoryRouter><Header variant="full" /></MemoryRouter>)
    expect(bells()).toHaveLength(0)
  })
  it('the /app top bar: the bell', () => {
    mockAuth.firebaseUser = { uid: 'u1' }
    mockAuth.user = { id: 'u1', name: 'Ana' }
    render(<MemoryRouter><ViewAsProvider><Topbar title="Mi panel" caps={caps} /></ViewAsProvider></MemoryRouter>)
    expect(bells()).toHaveLength(1)
  })
})

describe('the routes', () => {
  const app = readFileSync(resolve(__dirname, '../../../../App.tsx'), 'utf8')
  it('/app/notificaciones and /app/notificaciones/ajustes are inside the signed-in /app area', () => {
    expect(app).toMatch(/<Route path="notificaciones" element={<NotificationsPage \/>} \/>/)
    expect(app).toMatch(/<Route path="notificaciones\/ajustes" element={<NotificationSettingsPage \/>} \/>/)
  })
})
