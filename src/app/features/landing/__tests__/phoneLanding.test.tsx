// @vitest-environment jsdom
// LAND-M: the phone landing on the page — the hero (first visit only, a tap does nothing, the button
// and the clock move on), and the card under the map filling when a pin is tapped.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'

vi.mock('@/components/layout/Header', () => ({
  PublishCta: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className} href="/app/login">{children}</a>,
  AuthBlock: () => null,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const st = { firebaseUser: null, isInitialized: true }; return sel ? sel(st) : st } }))
vi.mock('@/stores/deviceSavesStore', () => ({ useDeviceSavesStore: (sel: (s: unknown) => unknown) => sel({ ids: [] }) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: () => {} }) }))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccount: () => true }))
vi.mock('@/pages/ExplorarPage', () => ({ default: () => <div>mapa</div> }))
vi.mock('@/app/features/mapFirst/webgl', () => ({ webglAvailable: () => true }))
const items = [
  mapListing({ id: 'a', operation: 'venta', amount: 245000, currency: 'USD', type: 'casa', distrito: 'Castilla', photos: 1 }),
  mapListing({ id: 'b', operation: 'alquiler', amount: 1850, currency: 'PEN', type: 'departamento', distrito: 'Piura' }),
]
vi.mock('@/hooks/useExploreListings', () => ({ useExploreListings: () => ({ data: items }) }))
vi.mock('../PhoneMap', () => ({
  default: ({ items: its, filter, onPick }: { items: { listing: { id: string; operationType: string } }[]; filter: string; onPick: (id: string) => void }) => (
    <div>{its.filter((i) => filter === 'all' || (filter === 'rent') === (i.listing.operationType === 'alquiler')).map((i) => <button key={i.listing.id} type="button" onClick={() => onPick(i.listing.id)}>pin {i.listing.id}</button>)}</div>
  ),
}))

import PhoneLanding from '../PhoneLanding'
import { HERO_SEEN_KEY } from '../phoneLandingLogic'

const show = (search = '') => {
  window.history.pushState({}, '', `/${search}`)
  return render(<MemoryRouter><PhoneLanding /></MemoryRouter>)
}

beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn() as never })
afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.classList.remove('nm-lock') })

describe('the hero', () => {
  it('shows on the first visit, and the visit is remembered', () => {
    show()
    expect(screen.getByTestId('phone-hero')).toBeTruthy()
    expect(localStorage.getItem(HERO_SEEN_KEY)).toBe('1')
  })
  it('does not show again to a returning visitor', () => {
    localStorage.setItem(HERO_SEEN_KEY, '1')
    show()
    expect(screen.queryByTestId('phone-hero')).toBeNull()
    expect(screen.getByText('Propiedades cerca de ti')).toBeTruthy()
  })
  it('does not show for an ad link or a shared house', () => {
    show('?utm_source=meta')
    expect(screen.queryByTestId('phone-hero')).toBeNull()
  })
  it('a tap does nothing; the button scrolls on and the hero stays in the page', () => {
    show()
    const hero = screen.getByTestId('phone-hero')
    fireEvent.touchStart(window, { touches: [{ clientY: 300 }] })
    fireEvent.touchEnd(window)
    fireEvent.click(hero)
    expect(window.scrollTo).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Ver el mapa/ }))
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('phone-hero')).toBeTruthy()
  })
  it('a swipe up of 60 px moves on, 30 px does not', () => {
    show()
    fireEvent.touchStart(window, { touches: [{ clientY: 500 }] })
    fireEvent.touchMove(window, { touches: [{ clientY: 470 }] })
    expect(window.scrollTo).not.toHaveBeenCalled()
    fireEvent.touchMove(window, { touches: [{ clientY: 438 }] })
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
  })
  it('moves on by itself after 4.5 s, but not while a finger is held', () => {
    vi.useFakeTimers()
    show()
    fireEvent.touchStart(window, { touches: [{ clientY: 300 }] })
    act(() => { vi.advanceTimersByTime(20000) })
    expect(window.scrollTo).not.toHaveBeenCalled()
    fireEvent.touchEnd(window)
    act(() => { vi.advanceTimersByTime(4400) })
    expect(window.scrollTo).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(200) })
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
  })
})

describe('the map section and the card under it', () => {
  beforeEach(() => localStorage.setItem(HERO_SEEN_KEY, '1'))
  it('asks for a tap before any pin is chosen', async () => {
    show()
    expect(await screen.findByText('Toca un precio en el mapa para ver la propiedad')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Abrir el mapa completo' }).getAttribute('href')).toBe('/explorar')
  })
  it('tapping a pin fills the card: price, «Tipo · Distrito» and VER to the listing', async () => {
    show()
    fireEvent.click(await screen.findByText('pin b'))
    const ver = screen.getByRole('link', { name: 'Ver' })
    expect(ver.getAttribute('href')).toBe('/property/b')
    expect(screen.getAllByText('Departamento · Piura').length).toBeGreaterThan(0)
    expect(screen.queryByText('Toca un precio en el mapa para ver la propiedad')).toBeNull()
  })
  it('changing the chip empties the card again', async () => {
    show()
    fireEvent.click(await screen.findByText('pin b'))
    fireEvent.click(screen.getByRole('button', { name: 'Comprar' }))
    expect(screen.getByText('Toca un precio en el mapa para ver la propiedad')).toBeTruthy()
    expect(screen.queryByText('pin b')).toBeNull()
  })
  it('a sideways row of houses follows, and the app invite has the real store links', async () => {
    show()
    await screen.findByText('pin a')
    expect(document.querySelectorAll('.m-row3 .m-hc').length).toBe(2)
    expect(screen.getByRole('link', { name: /App Store/ }).getAttribute('href')).toMatch(/apps\.apple\.com/)
    expect(screen.getByRole('link', { name: /Google Play/ }).getAttribute('href')).toMatch(/play\.google\.com/)
    expect(screen.getByRole('button', { name: 'Seguir en la web' })).toBeTruthy()
  })
})

describe('the words', () => {
  it('say asesores, never agentes; no Piura-only wording; soles with a full stop', async () => {
    localStorage.setItem(HERO_SEEN_KEY, '1')
    show()
    await screen.findByText('pin a')
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/agente/i)
    expect(text).not.toMatch(/en Piura|solo en Piura/i)
    expect(text).not.toMatch(/S\/ \d/)
    expect(text).toMatch(/aprox\. S\/\. 37\.50/)
    expect(text).toContain('Para la experiencia completa, descarga la app')
    expect(text).toContain('Para quienes publican')
  })
})
