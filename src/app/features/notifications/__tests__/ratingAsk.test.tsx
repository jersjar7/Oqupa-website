// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { feed, serviceMock, rec } from './fakeFeed'

/** RATE-03 — the «¿Cómo te fue con …?» ask in the bell opens the rating window (concept B12). Behind `webRatings`. */
const auth = vi.hoisted(() => ({ state: { firebaseUser: { uid: 'u1' }, user: { id: 'u1' } } }))
const sw = vi.hoisted(() => ({ on: true }))
const rt = vi.hoisted(() => ({ invite: vi.fn(), getProfile: vi.fn() }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(auth.state) : auth.state) }))
vi.mock('../notificationsService', () => serviceMock())
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => sw.on, useCapabilitySwitchState: () => sw.on }))
vi.mock('@/app/features/ratings/ratingsService', () => ({ ratingsService: { invite: rt.invite, mine: vi.fn(), set: vi.fn(), answer: vi.fn(), remove: vi.fn() }, newRatingKey: () => 'k' }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getProfile: rt.getProfile } }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: vi.fn() }))

import NotificationBell from '../components/NotificationBell'
import NotificationsPage from '../pages/NotificationsPage'
import { useNotificationsStore } from '../notificationsStore'
import { invite } from '@/app/features/ratings/__tests__/fixtures'

const Where = () => <p data-testid="where">{useLocation().pathname}</p>
const ask = rec({ id: 'r1', type: 'ratingAsk', title: '¿Cómo te fue con Lucía?', body: 'Cuéntanos.', data: { asesorUid: 'lu' } })

beforeEach(() => {
  feed.listeners.length = 0
  vi.clearAllMocks()
  useNotificationsStore.getState().reset()
  sw.on = true
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false }
  rt.invite.mockResolvedValue(invite({}))
  rt.getProfile.mockResolvedValue({ uid: 'lu', name: 'Lucía Paredes', photoKey: null })
})
afterEach(cleanup)

const bellOpen = () => {
  render(<MemoryRouter initialEntries={['/explorar']}><NotificationBell /><Routes><Route path="*" element={<Where />} /></Routes></MemoryRouter>)
  act(() => feed.push([ask]))
  fireEvent.click(screen.getByRole('button', { name: /^Notificaciones/ }))
}

describe('the ask in the bell', () => {
  it('opens the rating window and marks the row read', async () => {
    bellOpen()
    fireEvent.click(screen.getByText('¿Cómo te fue con Lucía?'))
    expect(await screen.findByText('¿Fuiste a la visita con Lucía Paredes?')).toBeTruthy()
    expect(feed.markNotificationRead).toHaveBeenCalled()
    expect(screen.getByTestId('where').textContent).toBe('/explorar')
  })

  it('with no open right to rate, it falls back to the list', async () => {
    rt.invite.mockResolvedValue(null)
    bellOpen()
    fireEvent.click(screen.getByText('¿Cómo te fue con Lucía?'))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/notificaciones'))
    expect(screen.queryByText(/¿Fuiste a la visita/)).toBeNull()
  })

  it('switch off: the list, and no ratings read', async () => {
    sw.on = false
    bellOpen()
    fireEvent.click(screen.getByText('¿Cómo te fue con Lucía?'))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/notificaciones'))
    expect(rt.invite).not.toHaveBeenCalled()
  })

  it('on the Notificaciones page it opens the window too', async () => {
    render(<MemoryRouter initialEntries={['/app/notificaciones']}><NotificationsPage /></MemoryRouter>)
    act(() => feed.push([ask]))
    fireEvent.click(screen.getByText('¿Cómo te fue con Lucía?'))
    expect(await screen.findByText('¿Fuiste a la visita con Lucía Paredes?')).toBeTruthy()
  })
})
