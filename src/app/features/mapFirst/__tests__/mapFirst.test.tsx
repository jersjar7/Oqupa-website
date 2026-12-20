// @vitest-environment jsdom
// VAR-02 / ADR-099 #1: oqupa.com opens on the map with one welcome card.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

let state: boolean | 'loading' = 'loading'
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: () => state,
  useCapabilitySwitch: () => state === true,
}))
vi.mock('@/pages/LandingPage', () => ({ default: () => <p>landing</p> }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => false, useMediaQuery: () => false }))
vi.mock('@/pages/ExplorePage', () => ({ default: () => <p>map</p> }))

const mod = await import('../mapFirst')
const { default: HomeRoute } = await import('../HomeRoute')
const show = () => render(<MemoryRouter><HomeRoute /></MemoryRouter>)

beforeEach(() => {
  localStorage.clear()
  mod.__resetWelcomeForTests()
  state = true
})

describe('the first visit', () => {
  it('still reading the switch: nothing yet', () => {
    state = 'loading'
    const { container } = show()
    expect(container.textContent).toBe('')
  })
  it('off: the landing page, as today', () => {
    state = false
    show()
    expect(screen.getByText('landing')).toBeTruthy()
    expect(screen.queryByText('map')).toBeNull()
  })
  it('on: the map with the welcome card over it', () => {
    show()
    expect(screen.getByText('map')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: /Las casas de Piura, en un mapa\./ })).toBeTruthy()
    expect(mod.isWelcomeShowing()).toBe(true)
  })
  it('EMPEZAR A EXPLORAR closes it, leaves the map, and it never returns', () => {
    const view = show()
    fireEvent.click(screen.getByRole('button', { name: 'Empezar a explorar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('map')).toBeTruthy()
    expect(mod.isWelcomeShowing()).toBe(false)
    expect(localStorage.getItem(mod.WELCOME_SEEN_KEY)).toBe('1')
    view.unmount()
    mod.__resetWelcomeForTests()
    show()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('the X closes it the same way', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem(mod.WELCOME_SEEN_KEY)).toBe('1')
  })
  it('Mira cómo goes to the asesor sign-up', () => {
    show()
    expect(screen.getByRole('link', { name: /Mira cómo/ }).getAttribute('href')).toBe('/app/realtor-registration')
  })
  it('a browser that remembers the welcome shows the map alone', () => {
    localStorage.setItem(mod.WELCOME_SEEN_KEY, '1')
    show()
    expect(screen.getByText('map')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => {})
  })
  it('works when storage is blocked', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    show()
    expect(screen.getByRole('dialog')).toBeTruthy()
    spy.mockRestore()
  })
})

describe('the tab bar and the cookie card follow the map', () => {
  it('Mapa lights on / only when the map is the home', async () => {
    const { publicTabs } = await import('@/app/components/shell/BottomTabs')
    const mapa = (home: boolean) => publicTabs(false, home).find((t) => t.id === 'mapa')!
    expect(mapa(true).match('/')).toBe(true)
    expect(mapa(false).match('/')).toBe(false)
    expect(mapa(false).match('/explorar')).toBe(true)
  })
})
