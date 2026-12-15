// @vitest-environment jsdom
// DISC-02 — the slim footer under Explorar's list (w-home): Privacidad,
// Cookies, Términos, Ayuda and the Libro de Reclamaciones.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ libro: true, cookies: 0 }))
vi.mock('@/components/AppStoreBadges', () => ({ default: () => null }))
vi.mock('@/lib/cookieSettings', () => ({ openCookieSettings: () => { state.cookies++ } }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'libroReclamaciones' && state.libro }))

import { ExplorarFooter } from '../Footer'

describe('ExplorarFooter', () => {
  it('every link the concept lists, in its order', () => {
    render(<MemoryRouter><ExplorarFooter /></MemoryRouter>)
    const footer = screen.getByTestId('explorar-footer')
    expect(footer.textContent).toBe('© 2026 OqupaPrivacidadCookiesTérminosAyudaLibro de Reclamaciones')
    expect(screen.getByRole('link', { name: 'Privacidad' }).getAttribute('href')).toBe('/privacy')
    expect(screen.getByRole('link', { name: 'Términos' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: 'Libro de Reclamaciones' }).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })
  it('Cookies reopens the cookie choice', () => {
    render(<MemoryRouter><ExplorarFooter /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Cookies' }))
    expect(state.cookies).toBe(1)
  })
  it('Ayuda opens the help channels without signing in', () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }
    render(<MemoryRouter><ExplorarFooter /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Ayuda' }))
    expect(screen.getByText('Escríbenos por WhatsApp')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Reportar un problema' }).getAttribute('href')).toBe('/reportar')
  })
  it('no Libro link while its switch is off', () => {
    state.libro = false
    render(<MemoryRouter><ExplorarFooter /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: 'Libro de Reclamaciones' })).toBeNull()
    state.libro = true
  })
})
