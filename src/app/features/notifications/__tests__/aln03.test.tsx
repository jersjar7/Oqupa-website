// @vitest-environment jsdom
//
// ALN-03 — Notificaciones empty as drawn in batch B (w-notifs-empty,
// w-notifs-empty-menu), behind the webConceptAlign switch: «Sin
// notificaciones» and the line on what will arrive here, the same words as
// the app (ALN-02). The page shows it in a white card under the bell; the
// bell's window shows it small, with nothing else under it. Off: as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { feed, serviceMock } from './fakeFeed'

const auth = vi.hoisted(() => ({ state: { firebaseUser: { uid: 'u1' }, user: { id: 'u1' } } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(auth.state) : auth.state) }))
vi.mock('../notificationsService', () => serviceMock())
const sw = vi.hoisted(() => ({ align: true, prefs: true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => (n === 'webConceptAlign' ? sw.align : sw.prefs),
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: vi.fn() }))

import NotificationsPage from '../pages/NotificationsPage'
import NotificationBell from '../components/NotificationBell'
import { useNotificationsStore } from '../notificationsStore'

const LINE = 'Aquí te avisamos si baja de precio algo que guardaste y cuando publican quienes sigues.'
const OLD_LINE = 'Te avisaremos cuando haya actualizaciones importantes sobre tus propiedades.'

beforeEach(() => {
  feed.listeners.length = 0
  vi.clearAllMocks()
  useNotificationsStore.getState().reset()
  sw.align = true
  sw.prefs = true
})
afterEach(cleanup)

const renderPage = () => render(<MemoryRouter><NotificationsPage /></MemoryRouter>)
const openBell = () => {
  render(<MemoryRouter><NotificationBell /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /^Notificaciones/ }))
}

describe('the Notificaciones page, empty (w-notifs-empty)', () => {
  it('on: «Sin notificaciones» and the new line, in a white card; Ajustes stays', () => {
    renderPage()
    act(() => feed.push([]))
    const title = screen.getByRole('heading', { name: 'Sin notificaciones' })
    expect(screen.getByText(LINE)).toBeTruthy()
    expect(screen.queryByText(OLD_LINE)).toBeNull()
    expect(title.closest('[data-empty-card]')!.className).toMatch(/bg-white/)
    expect(screen.getByRole('link', { name: /Ajustes/ })).toBeTruthy()
  })
  it('off: the line as before', () => {
    sw.align = false
    renderPage()
    act(() => feed.push([]))
    expect(screen.getByText(OLD_LINE)).toBeTruthy()
    expect(screen.queryByText(LINE)).toBeNull()
  })
})

describe('the bell’s window, empty (w-notifs-empty-menu)', () => {
  it('on: «Sin notificaciones» and the line, no «Ver todas», no «Marcar todo como leído»', () => {
    openBell()
    act(() => feed.push([]))
    expect(screen.getByText('Sin notificaciones')).toBeTruthy()
    expect(screen.getByText(LINE)).toBeTruthy()
    expect(screen.queryByText('No tienes notificaciones')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ver todas' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Marcar todo como leído' })).toBeNull()
  })
  it('off: one line and «Ver todas», as before', () => {
    sw.align = false
    openBell()
    act(() => feed.push([]))
    expect(screen.getByText('No tienes notificaciones')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver todas' })).toBeTruthy()
  })
  it('on, with notifications: the list and «Ver todas» as before', async () => {
    const { rec } = await import('./fakeFeed')
    openBell()
    act(() => feed.push([rec()]))
    expect(screen.queryByText('Sin notificaciones')).toBeNull()
    expect(screen.getByRole('link', { name: 'Ver todas' })).toBeTruthy()
  })
})
