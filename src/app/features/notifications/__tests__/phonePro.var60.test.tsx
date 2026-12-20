// @vitest-environment jsdom
// VAR-60 (m-w-notifs) — Notificaciones on a phone with the drawn shell: «2 sin
// leer» with «Marcar todo como leído» on the same line, no Ajustes link (it is
// «Qué avisos y cuándo» in Ajustes), and the groups without dividing lines.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { feed, serviceMock, rec } from './fakeFeed'

const auth = vi.hoisted(() => ({ state: { firebaseUser: { uid: 'u1' }, user: { id: 'u1' } } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(auth.state) : auth.state) }))
vi.mock('../notificationsService', () => serviceMock())
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => true }))
const pro = vi.hoisted(() => ({ on: true }))
vi.mock('@/app/components/shell/phonePro', async (orig) => ({ ...(await orig<typeof import('@/app/components/shell/phonePro')>()), usePhonePro: () => pro.on }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: vi.fn() }))

import NotificationsPage from '../pages/NotificationsPage'
import { useNotificationsStore } from '../notificationsStore'

const renderPage = () => render(<MemoryRouter><NotificationsPage /></MemoryRouter>)

beforeEach(() => {
  feed.listeners.length = 0
  vi.clearAllMocks()
  useNotificationsStore.getState().reset()
  pro.on = true
})
afterEach(cleanup)

describe('Notificaciones with the phone shell', () => {
  it('«2 sin leer» and «Marcar todo como leído» share a line; Ajustes is not there', () => {
    renderPage()
    act(() => feed.push([rec({ id: 'a' }), rec({ id: 'b' }), rec({ id: 'c', isRead: true })]))
    const line = screen.getByTestId('unread-line')
    expect(line.textContent).toContain('2 sin leer')
    expect(line.querySelector('button')?.textContent).toBe('Marcar todo como leído')
    expect(screen.queryByRole('link', { name: 'Ajustes' })).toBeNull()
  })
  it('«1 sin leer», and nothing to mark when all are read', () => {
    renderPage()
    act(() => feed.push([rec({ id: 'a' })]))
    expect(screen.getByTestId('unread-line').textContent).toContain('1 sin leer')
    cleanup()
    feed.listeners.length = 0
    useNotificationsStore.getState().reset()
    renderPage()
    act(() => feed.push([rec({ id: 'a', isRead: true })]))
    expect(screen.queryByTestId('unread-line')).toBeNull()
  })
  it('marking all works from that line', async () => {
    renderPage()
    act(() => feed.push([rec({ id: 'a' })]))
    fireEvent.click(screen.getByRole('button', { name: 'Marcar todo como leído' }))
    await waitFor(() => expect(feed.markAllNotificationsRead).toHaveBeenCalled())
  })
  it('nothing yet (W-L131): «Aún no tienes avisos» and the small line, no card', () => {
    renderPage()
    act(() => feed.push([]))
    expect(screen.getByRole('heading', { name: 'Aún no tienes avisos' })).toBeTruthy()
    expect(screen.getByText('Cuando haya algo para ti, lo verás aquí.')).toBeTruthy()
    expect(screen.queryByText('Sin notificaciones')).toBeNull()
    expect(document.querySelector('[data-empty-card]')).toBeNull()
  })
  it('switch off: the link row with Ajustes, as before', () => {
    pro.on = false
    renderPage()
    act(() => feed.push([rec({ id: 'a' })]))
    expect(screen.queryByTestId('unread-line')).toBeNull()
    expect(screen.getByRole('link', { name: 'Ajustes' })).toBeTruthy()
  })
})
