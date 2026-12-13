// @vitest-environment jsdom
//
// DISC-19 — the bell in the website's top bar (concept w-notifs): a green dot
// while any of the newest 50 is unread (the app's badge counts the same
// records), and a panel that matches the phone's list — day groups, the
// listing photo, "Marcar todo como leído", "Ver todas".
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { feed, serviceMock, rec } from './fakeFeed'

const auth = vi.hoisted(() => ({ state: { firebaseUser: { uid: 'u1' } as { uid: string } | null, user: { id: 'u1' } as object | null } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(auth.state) : auth.state) }))
vi.mock('../notificationsService', () => serviceMock())

import NotificationBell, { panelRight } from '../components/NotificationBell'
import { useNotificationsStore } from '../notificationsStore'

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}
const renderBell = () => render(
  <MemoryRouter initialEntries={['/explorar']}>
    <NotificationBell />
    <Routes><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter>,
)
const bell = () => screen.getByRole('button', { name: /^Notificaciones/ })

beforeEach(() => {
  feed.listeners.length = 0
  vi.clearAllMocks()
  useNotificationsStore.getState().reset()
  auth.state = { firebaseUser: { uid: 'u1' }, user: { id: 'u1' } }
})
afterEach(cleanup)

describe('where the panel sits', () => {
  it('a phone: the full width less 16 px each side, wherever the bell is', () => {
    expect(panelRight(274, 390)).toBe(16)
    expect(panelRight(374, 390)).toBe(16)
  })
  it('wider: under the bell, its right edge on the bell’s', () => {
    expect(panelRight(1256, 1280)).toBe(24)
  })
  it('wider, a bell near the left: never closer than 16 px to the left edge', () => {
    expect(panelRight(386, 768)).toBe(768 - 16 - 400)
  })
})

describe('the bell', () => {
  it('signed out: no bell, nothing read', () => {
    auth.state = { firebaseUser: null, user: null }
    renderBell()
    expect(screen.queryByRole('button', { name: /^Notificaciones/ })).toBeNull()
    expect(feed.listeners).toHaveLength(0)
  })
  it('a dot while one is unread; none when all are read', () => {
    renderBell()
    act(() => feed.push([rec({ isRead: false }), rec({ id: 'n2', isRead: true })]))
    expect(bell().getAttribute('aria-label')).toBe('Notificaciones, hay novedades')
    expect(bell().querySelector('[data-dot]')).toBeTruthy()
    act(() => feed.push([rec({ isRead: true })]))
    expect(bell().getAttribute('aria-label')).toBe('Notificaciones')
    expect(bell().querySelector('[data-dot]')).toBeNull()
  })
  it('opens the panel: day groups, rows with the body, Ver todas', () => {
    renderBell()
    act(() => feed.push([rec(), rec({ id: 'old', title: 'Bajó de precio', body: 'Ahora S/ 2,200 al mes.', createdAt: new Date(Date.now() - 30 * 86400000), isRead: true })]))
    fireEvent.click(bell())
    expect(bell().getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Hoy', 'Anteriores'])
    expect(screen.getByText('Ya aparece en el mapa.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver todas' }).getAttribute('href')).toBe('/app/notificaciones')
  })
  it('the rows scroll inside the panel; Ver todas stays outside the scrolling box, always in sight', () => {
    renderBell()
    act(() => feed.push(Array.from({ length: 6 }, (_, i) => rec({ id: `n${i}`, title: `Aviso ${i}` }))))
    fireEvent.click(bell())
    const scroller = screen.getByRole('button', { name: /Aviso 0/ }).closest('.overflow-y-auto')!
    expect(scroller).toBeTruthy()
    expect(scroller.contains(screen.getByRole('link', { name: 'Ver todas' }))).toBe(false)
  })
  it('the panel is drawn at the page level, not inside the (blurred) header that holds the bell', () => {
    render(
      <MemoryRouter><header data-testid="hdr" className="backdrop-blur-xl"><NotificationBell /></header></MemoryRouter>,
    )
    act(() => feed.push([rec()]))
    fireEvent.click(bell())
    const panel = screen.getByRole('region', { name: 'Notificaciones' })
    expect(screen.getByTestId('hdr').contains(panel)).toBe(false)
  })
  it('shows the newest 6 at most; the rest are on the page', () => {
    renderBell()
    act(() => feed.push(Array.from({ length: 9 }, (_, i) => rec({ id: `n${i}`, title: `Aviso ${i}` }))))
    fireEvent.click(bell())
    expect(screen.getAllByRole('button', { name: /Aviso \d/ })).toHaveLength(6)
  })
  it('clicking a row marks it read, closes the panel and opens its screen', async () => {
    renderBell()
    act(() => feed.push([rec()]))
    fireEvent.click(bell())
    fireEvent.click(screen.getByRole('button', { name: /Tu propiedad está publicada/ }))
    expect(feed.markNotificationRead).toHaveBeenCalledWith('u1', 'n1')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/property/L1'))
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).toBeNull()
  })
  it('Marcar todo como leído: the dot clears at once and every unread record is written', async () => {
    renderBell()
    act(() => feed.push([rec(), rec({ id: 'n2' })]))
    fireEvent.click(bell())
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Marcar todo como leído' })) })
    expect(feed.markAllNotificationsRead).toHaveBeenCalledWith('u1')
    expect(bell().querySelector('[data-dot]')).toBeNull()
  })
  it('Marcar todo fails: says so in the panel', async () => {
    feed.markAllNotificationsRead.mockRejectedValueOnce(new Error('offline'))
    renderBell()
    act(() => feed.push([rec()]))
    fireEvent.click(bell())
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Marcar todo como leído' })) })
    expect(screen.getByText('No pudimos marcarlas como leídas. Vuelve a intentarlo.')).toBeTruthy()
  })
  it('Escape closes the panel and gives focus back to the bell', () => {
    renderBell()
    act(() => feed.push([rec()]))
    fireEvent.click(bell())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).toBeNull()
    expect(document.activeElement).toBe(bell())
  })
  it('a click outside closes the panel', () => {
    renderBell()
    act(() => feed.push([rec()]))
    fireEvent.click(bell())
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).toBeNull()
  })
})
