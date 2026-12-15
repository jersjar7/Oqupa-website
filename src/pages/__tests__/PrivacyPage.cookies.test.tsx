// @vitest-environment jsdom
// The cookie section (Jerson, 2026-12-07): necessary cookies always on; Meta
// and Google Analytics only with permission, and their data goes to the US; how to change the choice — and no TikTok anywhere, since its pixel was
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
    expect(text).toMatch(/píxel de Meta y Google Analytics/)
    expect(text).toMatch(/Solo se cargan si eliges «Aceptar»/)
    expect(text).toMatch(/se envían a Estados Unidos/)
    expect(text).toMatch(/enlace «Cookies» al pie de cualquier página/)
  })

  it('"Cambiar mi elección" is in the button font, not the legal text\'s serif', () => {
    renderPage()
    expect(screen.getByRole('button', { name: 'Cambiar mi elección' }).className).toMatch(/\bfont-sans\b/)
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

describe('PrivacyPage — cookies with Elegir cookies on (DISC-13)', () => {
  it('names the three kinds, Meta as anuncios, and how Elegir works', async () => {
    vi.resetModules()
    vi.doMock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'cookieChoices' }))
    const { default: Page } = await import('../PrivacyPage')
    const { container } = render(<MemoryRouter><Page /></MemoryRouter>)
    const text = (container.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toMatch(/de tres tipos/)
    expect(text).toMatch(/Necesarias — siempre activas/)
    expect(text).toMatch(/De medición — solo con tu permiso: Google Analytics/)
    expect(text).toMatch(/De anuncios — solo con tu permiso: el píxel de Meta/)
    expect(text).toMatch(/en «Elegir» activas solo la que quieras/)
    expect(text).toMatch(/píxel de Meta solo se carga si aceptas las cookies de anuncios/)
    expect(text).toMatch(/se envían a Estados Unidos/)
    expect(text).not.toMatch(/tiktok/i)
    vi.doUnmock('@/lib/capabilitySwitches')
  })
})
