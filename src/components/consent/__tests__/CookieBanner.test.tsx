// @vitest-environment jsdom
// The cookie banner (Jerson, 2026-12-07): exact Spanish text, two buttons of
// equal weight, the choice stored and applied, and the footer link reopening
// it with the current choice shown.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const BODY =
  'Con tu permiso usamos cookies de Meta y Google Analytics para medir nuestros anuncios y cómo se usa Oqupa. Las necesarias para que el sitio funcione siempre están activas.'

async function renderBanner(path = '/') {
  vi.resetModules()
  const { default: CookieBanner } = await import('../CookieBanner')
  const suppression = await import('@/lib/analyticsSuppression')
  const settings = await import('@/lib/cookieSettings')
  render(<MemoryRouter initialEntries={[path]}><CookieBanner /></MemoryRouter>)
  return { suppression, settings }
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  cleanup()
})

describe('CookieBanner', () => {
  // VAR-07: the owner report loads no tracker whatever the choice (a private
  // page), so asking would be pointless, and at phone width the card covered
  // the report's numbers.
  it('never shows on the owner report page, where nothing it asks about can load', async () => {
    await renderBanner('/informe/abcdefghijklmnopqrstuv')
    expect(screen.queryByRole('region', { name: 'Cookies' })).toBeNull()
  })

  it('shows the exact title, text and link before a choice', async () => {
    await renderBanner()
    expect(screen.getByRole('heading', { name: 'Cookies' })).toBeTruthy()
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent?.replace(/\s+/g, ' ').trim() === BODY)).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Más información' })
    expect(link.getAttribute('href')).toBe('/privacy#cookies')
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull()
  })

  it('gives ACEPTAR and RECHAZAR the same look', async () => {
    await renderBanner()
    const accept = screen.getByRole('button', { name: 'ACEPTAR' })
    const reject = screen.getByRole('button', { name: 'RECHAZAR' })
    expect(accept.className).toBe(reject.className)
  })

  it('ACEPTAR stores the choice, turns measurement on and closes', async () => {
    const { suppression } = await renderBanner()
    fireEvent.click(screen.getByRole('button', { name: 'ACEPTAR' }))
    expect(suppression.getCookieConsent()).toBe('accepted')
    expect(JSON.parse(localStorage.getItem('oqupa:cookie-consent')!).choice).toBe('accepted')
    expect(screen.queryByRole('region', { name: 'Cookies' })).toBeNull()
  })

  it('RECHAZAR stores the choice and closes', async () => {
    const { suppression } = await renderBanner()
    fireEvent.click(screen.getByRole('button', { name: 'RECHAZAR' }))
    expect(suppression.getCookieConsent()).toBe('rejected')
    expect(screen.queryByRole('region', { name: 'Cookies' })).toBeNull()
  })

  it('stays closed on the next visit once a choice is stored', async () => {
    localStorage.setItem('oqupa:cookie-consent', JSON.stringify({ v: 1, choice: 'rejected', at: new Date().toISOString() }))
    await renderBanner()
    expect(screen.queryByRole('region', { name: 'Cookies' })).toBeNull()
  })

  it('the footer link reopens it showing the current choice, and it can be changed', async () => {
    localStorage.setItem('oqupa:cookie-consent', JSON.stringify({ v: 1, choice: 'accepted', at: new Date().toISOString() }))
    const { suppression, settings } = await renderBanner()
    act(() => settings.openCookieSettings())
    expect(screen.getByText('Tu elección actual:').textContent).toMatch(/Aceptar/)
    expect(screen.getByRole('button', { name: 'ACEPTAR' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'RECHAZAR' }))
    expect(suppression.getCookieConsent()).toBe('rejected')
  })

  it('reopened, it can be closed without changing the choice', async () => {
    localStorage.setItem('oqupa:cookie-consent', JSON.stringify({ v: 1, choice: 'rejected', at: new Date().toISOString() }))
    const { suppression, settings } = await renderBanner()
    act(() => settings.openCookieSettings())
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('region', { name: 'Cookies' })).toBeNull()
    expect(suppression.getCookieConsent()).toBe('rejected')
  })
})
