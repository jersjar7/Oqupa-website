// @vitest-environment jsdom
// DISC-13 — "Elegir cookies", behind the `cookieChoices` switch. Off: the live
// card, unchanged (no ELEGIR, the footer reopens the card). On: the card gains
// ELEGIR; the window has Necesarias (always on), Medición and Anuncios (off
// until chosen); GUARDAR stores the mix; the footer opens the window directly.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const sw = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => name === 'cookieChoices' && sw.on,
}))

// jsdom has no <dialog>.showModal / close.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

async function renderBanner() {
  vi.resetModules()
  const { default: CookieBanner } = await import('../CookieBanner')
  const suppression = await import('@/lib/analyticsSuppression')
  const settings = await import('@/lib/cookieSettings')
  render(<MemoryRouter><CookieBanner /></MemoryRouter>)
  return { suppression, settings }
}

const card = () => screen.queryByRole('region', { name: 'Cookies' })
const chooser = () => screen.queryByRole('dialog', { name: 'Cookies' })

beforeEach(() => {
  localStorage.clear()
  sw.on = true
})
afterEach(() => cleanup())

describe('switch off — the live card, exactly', () => {
  it('has no ELEGIR, and the footer link reopens the card', async () => {
    sw.on = false
    const { settings } = await renderBanner()
    expect(screen.queryByRole('button', { name: 'Elegir' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'RECHAZAR' }))
    expect(card()).toBeNull()
    act(() => settings.openCookieSettings())
    expect(card()).not.toBeNull()
    expect(chooser()).toBeNull()
  })
})

describe('switch on', () => {
  it('keeps ACEPTAR and RECHAZAR as they are and adds ELEGIR', async () => {
    await renderBanner()
    const accept = screen.getByRole('button', { name: 'ACEPTAR' })
    const reject = screen.getByRole('button', { name: 'RECHAZAR' })
    expect(accept.className).toBe(reject.className)
    expect(screen.getByRole('link', { name: 'Más información' }).getAttribute('href')).toBe('/privacy#cookies')
    expect(screen.getByRole('button', { name: 'Elegir' })).toBeTruthy()
  })

  it('ELEGIR opens the window: necessary always on, Medición and Anuncios off until chosen', async () => {
    await renderBanner()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir' }))
    const dialog = within(chooser()!)
    expect(dialog.getByText('Tú eliges qué usamos. Puedes cambiarlo cuando quieras.')).toBeTruthy()
    expect(dialog.getByText('Necesarias')).toBeTruthy()
    expect(dialog.getByText('Siempre activas')).toBeTruthy()
    expect(dialog.getByText('Google Analytics: cómo se usa Oqupa.')).toBeTruthy()
    expect(dialog.getByText('Meta: medir nuestros anuncios.')).toBeTruthy()
    expect(dialog.getByRole('switch', { name: 'Medición' }).getAttribute('aria-checked')).toBe('false')
    expect(dialog.getByRole('switch', { name: 'Anuncios' }).getAttribute('aria-checked')).toBe('false')
    expect(dialog.getAllByRole('switch')).toHaveLength(2)
  })

  it('RECHAZAR TODAS and ACEPTAR TODAS look the same', async () => {
    await renderBanner()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir' }))
    const dialog = within(chooser()!)
    expect(dialog.getByRole('button', { name: 'RECHAZAR TODAS' }).className).toBe(
      dialog.getByRole('button', { name: 'ACEPTAR TODAS' }).className,
    )
  })

  it('Medición only + GUARDAR: stores the mix, closes the window and the card', async () => {
    const { suppression } = await renderBanner()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir' }))
    fireEvent.click(within(chooser()!).getByRole('switch', { name: 'Medición' }))
    fireEvent.click(within(chooser()!).getByRole('button', { name: 'GUARDAR' }))
    expect(suppression.getCookiePurposes()).toEqual({ measurement: true, ads: false })
    expect(chooser()).toBeNull()
    expect(card()).toBeNull()
  })

  it('closing the window without saving keeps the card and stores nothing', async () => {
    const { suppression } = await renderBanner()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir' }))
    fireEvent.click(within(chooser()!).getByRole('switch', { name: 'Anuncios' }))
    fireEvent.click(within(chooser()!).getByRole('button', { name: 'Cerrar' }))
    expect(chooser()).toBeNull()
    expect(card()).not.toBeNull()
    expect(suppression.getCookiePurposes()).toBeNull()
  })

  it('the footer link opens the window with the saved choice, and it can be changed', async () => {
    const { suppression, settings } = await renderBanner()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir' }))
    fireEvent.click(within(chooser()!).getByRole('switch', { name: 'Medición' }))
    fireEvent.click(within(chooser()!).getByRole('button', { name: 'GUARDAR' }))

    act(() => settings.openCookieSettings())
    expect(card()).toBeNull()
    const dialog = within(chooser()!)
    expect(dialog.getByRole('switch', { name: 'Medición' }).getAttribute('aria-checked')).toBe('true')
    expect(dialog.getByRole('switch', { name: 'Anuncios' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(dialog.getByRole('button', { name: 'ACEPTAR TODAS' }))
    expect(suppression.getCookieConsent()).toBe('accepted')
    expect(chooser()).toBeNull()
  })

  it('a reopened card names a mix in words', async () => {
    localStorage.setItem('oqupa:cookie-consent', JSON.stringify({ v: 1, choice: 'custom', measurement: true, ads: false }))
    sw.on = false
    const { settings } = await renderBanner()
    act(() => settings.openCookieSettings())
    expect(card()!.textContent).toMatch(/Tu elección actual: Solo medición/)
  })
})
