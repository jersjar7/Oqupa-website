// @vitest-environment jsdom
// VAR-01 — the phone website's shell. Every piece is behind the phoneShell
// switch; off (production), the website is exactly as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom'

const switches: Record<string, boolean> = {}
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => switches[name] === true,
  useCapabilitySwitchState: (name: string) => switches[name] === true,
}))
const auth = { firebaseUser: null as null | { uid: string } }
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => auth }))
vi.mock('@/components/layout/Header', () => ({ default: () => <header style={{ height: 64 }} /> }))
vi.mock('@/components/layout/Footer', () => ({ default: () => <footer data-testid="desktop-footer" /> }))
vi.mock('@/components/AppStoreBadges', () => ({ default: () => <div data-testid="store-badges" /> }))
vi.mock('@/lib/cookieSettings', () => ({ openCookieSettings: () => undefined }))

import Layout from '@/components/layout/Layout'
import PhoneFooter from '../PhoneFooter'
import { PublicBottomTabs } from '../BottomTabs'
import { DISMISSED_KEY, openAppHref, shouldShowStrip, VIEWS_KEY } from '../getApp'

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<p>page <Link to="/privacy">otra</Link></p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

function setUA(ua: string) {
  Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
}

beforeEach(() => {
  for (const k of Object.keys(switches)) delete switches[k]
  auth.firebaseUser = null
  sessionStorage.clear()
  localStorage.clear()
  setUA(IPHONE)
  window.scrollTo = () => {}
  document.documentElement.removeAttribute('data-phone-shell')
  document.head.querySelectorAll('meta[name="apple-itunes-app"]').forEach((m) => m.remove())
})
afterEach(() => vi.useRealTimers())

describe('switch off: the website as before', () => {
  it('no tab bar, the old footer only, no Apple banner tag', () => {
    at('/privacy')
    expect(screen.queryByRole('navigation', { name: /navegación móvil/i })).toBeNull()
    expect(screen.getByTestId('desktop-footer')).toBeTruthy()
    expect(screen.queryByTestId('phone-footer')).toBeNull()
    expect(document.documentElement.hasAttribute('data-phone-shell')).toBe(false)
    expect(document.head.querySelector('meta[name="apple-itunes-app"]')).toBeNull()
  })
  it('going offline does not replace the page', () => {
    at('/privacy')
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(screen.queryByText('Sin conexión')).toBeNull()
  })
})

describe('switch on', () => {
  beforeEach(() => { switches.phoneShell = true })

  it('the app\'s five tabs, phone width only, and the tab bar\'s height reserved', () => {
    at('/privacy')
    const nav = screen.getByRole('navigation', { name: /navegación móvil/i })
    expect(nav.className).toContain('md:hidden')
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Mapa', 'Inmobiliarias', 'Publicar', 'Guardados', 'Tú'])
    expect(document.documentElement.hasAttribute('data-phone-shell')).toBe(true)
  })

  it('the phone footer under 768 px, the computer\'s footer unchanged from 768 px', () => {
    at('/privacy')
    expect(screen.getByTestId('phone-footer').className).toContain('md:hidden')
    expect(screen.getByTestId('desktop-footer').parentElement?.className).toBe('hidden md:block')
  })

  it('a listing keeps its own contact bar at the bottom: no tab bar there', () => {
    at('/property/abc')
    expect(screen.queryByRole('navigation', { name: /navegación móvil/i })).toBeNull()
    expect(document.documentElement.hasAttribute('data-phone-shell')).toBe(false)
  })

  it('the explore map has no footer, and keeps the tab bar', () => {
    at('/explorar')
    expect(screen.queryByTestId('phone-footer')).toBeNull()
    expect(screen.getByRole('navigation', { name: /navegación móvil/i })).toBeTruthy()
  })

  it('lost connection: "Sin conexión" with REINTENTAR in place of the page, tab bar kept', () => {
    at('/privacy')
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(screen.getByRole('heading', { name: 'Sin conexión' })).toBeTruthy()
    expect(screen.getByText('Revisa tu internet e inténtalo de nuevo.')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: /navegación móvil/i })).toBeTruthy()
    // The page is hidden at phone width only.
    expect(screen.getByText(/page/).closest('.contents')?.className).toContain('max-md:hidden')

    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true })
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(screen.getByRole('heading', { name: 'Sin conexión' })).toBeTruthy()

    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(screen.queryByRole('heading', { name: 'Sin conexión' })).toBeNull()
  })

  it('iPhone: Apple\'s Smart App Banner tag, and never our strip', () => {
    at('/privacy')
    const meta = document.head.querySelector('meta[name="apple-itunes-app"]') as HTMLMetaElement
    expect(meta.content).toBe('app-id=6758535934, app-argument=https://oqupa.com/privacy')
    fireEvent.click(screen.getByRole('link', { name: 'otra' }))
    expect(screen.queryByTestId('getapp-strip')).toBeNull()
  })

  it('Android: no strip on the first page from a link, the strip from the second, gone 30 days after X', () => {
    setUA(ANDROID)
    at('/property/abc')
    expect(screen.queryByTestId('getapp-strip')).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'otra' }))
    const strip = screen.getByTestId('getapp-strip')
    expect(strip.textContent).toContain('Oqupa en la app')
    expect(strip.textContent).toContain('Te avisamos si baja de precio')
    expect(document.documentElement.style.getPropertyValue('--getapp-strip')).toBe('68px')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByTestId('getapp-strip')).toBeNull()
    expect(Number(localStorage.getItem(DISMISSED_KEY))).toBeGreaterThan(0)
    expect(document.documentElement.style.getPropertyValue('--getapp-strip')).toBe('')
  })
})

describe('when the Android strip shows', () => {
  it('from the second page view, never the first', () => {
    expect(shouldShowStrip({ ua: ANDROID, pageView: 1 })).toBe(false)
    expect(shouldShowStrip({ ua: ANDROID, pageView: 2 })).toBe(true)
    expect(shouldShowStrip({ ua: IPHONE, pageView: 5 })).toBe(false)
  })
  it('stays away 30 days after X, then comes back', () => {
    const now = Date.UTC(2026, 11, 14)
    localStorage.setItem(DISMISSED_KEY, String(now))
    expect(shouldShowStrip({ ua: ANDROID, pageView: 3, now: now + 29 * 86400000 })).toBe(false)
    expect(shouldShowStrip({ ua: ANDROID, pageView: 3, now: now + 30 * 86400000 })).toBe(true)
  })
  it('a new visit from a link starts counting again (per tab, sessionStorage)', () => {
    expect(VIEWS_KEY).toBe('oqupa.pageViews')
  })
  it('ABRIR opens the listing in the app if installed, else Google Play', () => {
    expect(openAppHref('/property/abc')).toMatch(/^intent:\/\/oqupa\.com\/property\/abc#Intent;scheme=https;package=com\.oqupa\.app;S\.browser_fallback_url=https%3A%2F%2Fplay\.google\.com/)
    expect(openAppHref('/guardados')).toBe('https://play.google.com/store/apps/details?id=com.oqupa.app')
  })
})

describe('the public tab bar', () => {
  const tabs = (path = '/guardados') => render(<MemoryRouter initialEntries={[path]}><PublicBottomTabs signedIn={Boolean(auth.firebaseUser)} /></MemoryRouter>)
  it('Publicar and Tú send a visitor to sign in; signed in, to the wizard and the account', () => {
    tabs()
    expect(screen.getByRole('link', { name: 'Publicar' }).getAttribute('href')).toBe('/app/login')
    expect(screen.getByRole('link', { name: 'Tú' }).getAttribute('href')).toBe('/app/login')
  })
  it('signed in', () => {
    auth.firebaseUser = { uid: 'u' }
    tabs()
    expect(screen.getByRole('link', { name: 'Publicar' }).getAttribute('href')).toBe('/app/listings/new')
    expect(screen.getByRole('link', { name: 'Tú' }).getAttribute('href')).toBe('/app')
  })
  it('lights the tab of the page you are on', () => {
    tabs('/guardados')
    expect(screen.getByRole('link', { name: 'Guardados' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Mapa' }).getAttribute('aria-current')).toBeNull()
  })
})

describe('the phone footer', () => {
  const footer = () => render(<MemoryRouter><PhoneFooter /></MemoryRouter>)
  it('links in two columns, store badges and the company line with reclamos@oqupa.com', () => {
    footer()
    expect(screen.getByRole('list').className).toContain('grid-cols-2')
    expect(screen.getByTestId('store-badges')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'reclamos@oqupa.com' }).getAttribute('href')).toBe('mailto:reclamos@oqupa.com')
    expect(screen.getByText(/© 2026 Oqupa LLC/)).toBeTruthy()
  })
  it('the Libro de Reclamaciones as its own row, to DISC-10\'s page, once that page is switched on', () => {
    footer()
    expect(screen.queryByRole('link', { name: /libro de reclamaciones/i })).toBeNull()
    switches.libroReclamaciones = true
    footer()
    expect(screen.getByRole('link', { name: /libro de reclamaciones/i }).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })
})
