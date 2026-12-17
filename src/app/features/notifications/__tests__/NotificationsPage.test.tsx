// @vitest-environment jsdom
//
// DISC-19 — Todas las notificaciones (concept w-x-notifs): the newest 50,
// grouped by day as the app's list, "Marcar todo como leído", and "Ajustes"
// while the notification-preferences switch is on.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { feed, serviceMock, rec } from './fakeFeed'

const auth = vi.hoisted(() => ({ state: { firebaseUser: { uid: 'u1' }, user: { id: 'u1' } } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(auth.state) : auth.state) }))
vi.mock('../notificationsService', () => serviceMock())
const sw = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => sw.on }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: vi.fn() }))

import NotificationsPage from '../pages/NotificationsPage'
import { useNotificationsStore } from '../notificationsStore'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}
const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/notificaciones']}>
    <Routes>
      <Route path="/app/notificaciones" element={<><NotificationsPage /><Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const DAY = 86_400_000

beforeEach(() => {
  feed.listeners.length = 0
  vi.clearAllMocks()
  useNotificationsStore.getState().reset()
  sw.on = true
})
afterEach(cleanup)

describe('Todas las notificaciones', () => {
  it('loading, then the groups in order with every row', () => {
    renderPage()
    expect(screen.getByText('Cargando…')).toBeTruthy()
    act(() => feed.push([
      rec({ id: 'a', title: 'Hoy uno' }),
      rec({ id: 'b', title: 'Semana uno', body: 'b', createdAt: new Date(Date.now() - 2 * DAY) }),
      rec({ id: 'c', title: 'Viejo uno', body: 'c', createdAt: new Date(Date.now() - 20 * DAY), isRead: true }),
    ]))
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Hoy', 'Esta semana', 'Anteriores'])
    expect(screen.getAllByRole('button', { name: /uno/ })).toHaveLength(3)
  })
  it('the body is shown whole (not clamped) on the page', () => {
    renderPage()
    act(() => feed.push([rec({ body: 'Un texto largo que se lee entero aquí.' })]))
    expect(screen.getByText('Un texto largo que se lee entero aquí.').className).not.toMatch(/line-clamp/)
  })
  it('empty: the app’s words', () => {
    renderPage()
    act(() => feed.push([]))
    expect(screen.getByRole('heading', { name: 'Sin notificaciones' })).toBeTruthy()
    // Every switch is on here, webConceptAlign too: the drawn line (ALN-03, batch B note 1).
    expect(screen.getByText('Aquí te avisamos si baja de precio algo que guardaste y cuando publican quienes sigues.')).toBeTruthy()
  })
  it('the list cannot be read: says so', () => {
    renderPage()
    act(() => feed.listeners[0]!.onError(new Error('x')))
    expect(screen.getByText('No pudimos cargar tus notificaciones.')).toBeTruthy()
  })
  it('Marcar todo como leído while any is unread; marks every one', async () => {
    renderPage()
    act(() => feed.push([rec(), rec({ id: 'n2', title: 'Otro', body: 'x' })]))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Marcar todo como leído' })) })
    expect(feed.markAllNotificationsRead).toHaveBeenCalledWith('u1')
    expect(document.querySelector('[data-unread-dot]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Marcar todo como leído' })).toBeNull()
  })
  it('a row opens its screen and is marked read', async () => {
    renderPage()
    act(() => feed.push([rec()]))
    fireEvent.click(screen.getByRole('button', { name: /Tu propiedad está publicada/ }))
    expect(feed.markNotificationRead).toHaveBeenCalledWith('u1', 'n1')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/property/L1'))
  })
  it('a row whose screen is this list (not built yet) is only marked read; the page stays', () => {
    renderPage()
    act(() => feed.push([rec({ type: 'approvalWaiting', data: {} })]))
    fireEvent.click(screen.getByRole('button', { name: /Tu propiedad está publicada/ }))
    expect(feed.markNotificationRead).toHaveBeenCalled()
    expect(screen.getByTestId('where').textContent).toBe('/app/notificaciones')
  })
  it('Ajustes opens the settings while the switch is on; hidden while off', () => {
    renderPage()
    act(() => feed.push([]))
    expect(screen.getByRole('link', { name: 'Ajustes' }).getAttribute('href')).toBe('/app/notificaciones/ajustes')
    cleanup()
    sw.on = false
    renderPage()
    expect(screen.queryByRole('link', { name: 'Ajustes' })).toBeNull()
  })
})
