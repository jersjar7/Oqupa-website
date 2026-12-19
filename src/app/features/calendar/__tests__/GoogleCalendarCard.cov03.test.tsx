// @vitest-environment jsdom
// COV-03 — Mi perfil's Google Calendar card as drawn (w-profile-calendar,
// w-profile-calendar-off): the calendar icon by GOOGLE CALENDAR; the address
// with its check; the Google buttons white with Google's colours, as on the
// sign-in; Desconectar a red text link; Sin acceso's two actions on one row;
// the dialog's CANCELAR / DESCONECTAR (red outline).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: vi.fn(() => call) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'u1' } }) }))
import GoogleCalendarCard from '../GoogleCalendarCard'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const status = (s: object) => call.mockResolvedValueOnce({ data: { status: 'ok', email: null, missing: null, canConnect: true, ...s } })
const renderCard = (state: object | null = null) => render(
  <MemoryRouter initialEntries={[{ pathname: '/app/profile', state }]}><GoogleCalendarCard uid="u1" /></MemoryRouter>,
)
beforeEach(() => call.mockReset())

describe('Google Calendar card as drawn', () => {
  it('the calendar icon beside GOOGLE CALENDAR', async () => {
    status({ state: 'not_connected' })
    const { container } = renderCard()
    await screen.findByRole('button', { name: /Continuar con Google/i })
    const label = screen.getByRole('heading', { name: 'Google Calendar' })
    expect(label.querySelector('[data-icon="calendar"]')).toBeTruthy()
    expect(container.querySelector('[data-icon="calendar"]')).toBeTruthy()
  })

  it('the Google buttons are white with Google\'s colours, as on the sign-in', async () => {
    status({ state: 'not_connected' })
    renderCard()
    const btn = await screen.findByRole('button', { name: /Continuar con Google/i })
    expect(btn.className).toContain('bg-white')
    expect(btn.className).not.toContain('bg-primary')
    expect(btn.querySelector('path[fill="#1976D2"]')).toBeTruthy()
  })

  it('connected: the check by the address; Desconectar is a red text link, not a full-width button', async () => {
    status({ state: 'connected', email: 'lucia.paredes@gmail.com' })
    renderCard()
    const email = await screen.findByText('lucia.paredes@gmail.com')
    expect(email.parentElement!.querySelector('[data-icon="connected"]')).toBeTruthy()
    const link = screen.getByRole('button', { name: 'Desconectar' })
    expect(link.className).toContain('text-error-strong')
    expect(link.className).not.toContain('w-full')
  })

  it('connected, any visit to the page: «Google Calendar conectado.» in green above the address (as drawn, design review r1)', async () => {
    status({ state: 'connected', email: 'lucia.paredes@gmail.com' })
    renderCard()
    await screen.findByText('lucia.paredes@gmail.com')
    const line = screen.getByText('Google Calendar conectado.')
    expect(line.className).toContain('text-secondary')
    expect(screen.getAllByText('Google Calendar conectado.')).toHaveLength(1)
  })

  it('Sin acceso: CONECTAR DE NUEVO and Desconectar on one row', async () => {
    status({ state: 'needs_reconnect', email: 'lucia.paredes@gmail.com' })
    renderCard()
    const again = await screen.findByRole('button', { name: /Conectar de nuevo/i })
    const off = screen.getByRole('button', { name: 'Desconectar' })
    expect(again.parentElement).toBe(off.parentElement)
  })

  it('the dialog: CANCELAR quiet, DESCONECTAR red outline', async () => {
    status({ state: 'connected', email: 'lucia.paredes@gmail.com' })
    renderCard()
    fireEvent.click(await screen.findByRole('button', { name: 'Desconectar' }))
    await screen.findByText(/Borraremos el calendario «Visitas de Oqupa»/)
    const dialog = screen.getByText(/Borraremos/).closest('dialog')!
    const buttons = [...dialog.querySelectorAll('button[data-variant]')]
    expect(buttons.map((b) => [b.textContent, b.getAttribute('data-variant')])).toEqual([
      ['Cancelar', 'ghost'], ['Desconectar', 'destructive'],
    ])
  })
})
