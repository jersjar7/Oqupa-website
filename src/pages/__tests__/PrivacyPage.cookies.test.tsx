// @vitest-environment jsdom
// The cookie section (Jerson, 2026-12-07): necessary cookies always on; Meta,
// Google Analytics and Metricool only with permission, and where their data
// goes; how to change the choice — and no TikTok anywhere, since its pixel was
// removed.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const { openMock } = vi.hoisted(() => ({ openMock: vi.fn() }))
vi.mock('@/lib/cookieSettings', () => ({ openCookieSettings: () => openMock() }))

import PrivacyPage from '../PrivacyPage'

function renderPage() {
  return render(<MemoryRouter><PrivacyPage /></MemoryRouter>)
}

describe('PrivacyPage — cookies', () => {
  it('has a "Cookies" section the banner can link to', () => {
    renderPage()
    const heading = screen.getByRole('heading', { level: 3, name: 'Cookies' })
    expect(heading.id).toBe('cookies')
  })

  it('says necessary cookies are always on and measurement ones need permission and go to the US', () => {
    const { container } = renderPage()
    const text = (container.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toMatch(/Necesarias — siempre activas/)
    expect(text).toMatch(/De medición — solo con tu permiso/)
    expect(text).toMatch(/píxel de Meta, Google Analytics y Metricool/)
    expect(text).toMatch(/Solo se cargan si eliges «Aceptar»/)
    expect(text).toMatch(/se envían a Estados Unidos \(Meta y Google\) y a España \(Metricool\)/)
    expect(text).toMatch(/Metricool:.*Solo se carga si aceptas las cookies de medición/)
    expect(text).toMatch(/enlace «Cookies» al pie de cualquier página/)
  })

  it('"Cambiar mi elección" reopens the banner', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar mi elección' }))
    expect(openMock).toHaveBeenCalledTimes(1)
  })

  it('no longer mentions TikTok', () => {
    const { container } = renderPage()
    expect(container.textContent).not.toMatch(/tiktok/i)
  })
})
