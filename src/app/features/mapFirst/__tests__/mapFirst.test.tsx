// @vitest-environment jsdom
// VAR-02 / ADR-099 #1: oqupa.com opens on the map with one welcome card.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

let state: boolean | 'loading' = 'loading'
// LAND-W / LAND-M: the newLanding switch is read apart from mapFirstHome (off unless a test turns it on).
let landing: boolean | 'loading' = false
// WEB-LANDING56: the 3D landing's own switch (landing3d), off unless a test turns it on.
let landing3d: boolean | 'loading' = false
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name?: string) => (name === 'newLanding' ? landing : name === 'landing3d' ? landing3d : state),
  useCapabilitySwitch: () => state === true,
}))
let placeName: string | null = 'Lambayeque'
vi.mock('@/lib/map/peruPlaces', () => ({ PeruPlaces: { load: async () => ({ departmentNameAt: () => placeName }) } }))
vi.mock('@/components/explore/mapbox/mapCamera', () => ({ loadMapboxCamera: () => null }))
vi.mock('@/pages/LandingPage', () => ({ default: () => <p>landing</p> }))
let desktop = false
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => desktop, useMediaQuery: () => desktop }))
vi.mock('@/app/features/landing/NewLanding', () => ({ default: () => <p>new landing</p> }))
vi.mock('@/app/features/landing/PhoneLanding', () => ({ default: () => <p>phone landing</p> }))
vi.mock('@/app/features/landing56/Landing56', () => ({ default: () => <p>3d landing</p> }))
let webgl = true
let mapThrows = false
vi.mock('../webgl', () => ({ webglAvailable: () => webgl }))
vi.mock('@/pages/ExplorePage', () => ({ default: () => { if (mapThrows) throw new Error('Failed to initialize WebGL'); return <p>map</p> } }))

const mod = await import('../mapFirst')
const { default: HomeRoute } = await import('../HomeRoute')
const show = () => render(<MemoryRouter><HomeRoute /></MemoryRouter>)

beforeEach(() => {
  localStorage.clear()
  mod.__resetWelcomeForTests()
  state = true
  landing = false
  landing3d = false
  webgl = true
  mapThrows = false
  desktop = false
})

describe('the 3D landing (WEB-LANDING56)', () => {
  it('switch on: `/` is the 3D landing, on a phone and on a computer, before the map and the older landings', async () => {
    landing3d = true; landing = true
    show()
    expect(await screen.findByText('3d landing')).toBeTruthy()
    expect(screen.queryByText('map')).toBeNull()
    expect(screen.queryByText('phone landing')).toBeNull()
  })
  it('still reading its switch: nothing yet', () => {
    landing3d = 'loading'
    expect(show().container.textContent).toBe('')
  })
  it('off: nothing changes', () => {
    landing3d = false
    show()
    expect(screen.queryByText('3d landing')).toBeNull()
  })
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
  it('on, but the browser has no WebGL: the landing page, no error', () => {
    webgl = false
    show()
    expect(screen.getByText('landing')).toBeTruthy()
    expect(screen.queryByText('map')).toBeNull()
  })
  it('on, WebGL looked fine but the map fails to start: the landing page, no error', () => {
    mapThrows = true
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    show()
    expect(screen.getByText('landing')).toBeTruthy()
    spy.mockRestore()
  })
  it('on: the map with the welcome card over it', async () => {
    show()
    expect(screen.getByText('map')).toBeTruthy()
    expect(await screen.findByRole('dialog', { name: 'Las casas de Lambayeque, en un mapa.' })).toBeTruthy()
    expect(mod.isWelcomeShowing()).toBe(true)
  })
  it('EMPEZAR A EXPLORAR closes it, leaves the map, and it never returns', async () => {
    const view = show()
    fireEvent.click((await screen.findByRole('button', { name: 'Empezar a explorar' })))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('map')).toBeTruthy()
    expect(mod.isWelcomeShowing()).toBe(false)
    expect(localStorage.getItem(mod.WELCOME_SEEN_KEY)).toBe('1')
    view.unmount()
    mod.__resetWelcomeForTests()
    show()
    await act(async () => {})
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('the X closes it the same way', async () => {
    show()
    fireEvent.click((await screen.findByRole('button', { name: 'Cerrar' })))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem(mod.WELCOME_SEEN_KEY)).toBe('1')
  })
  it('Mira cómo goes to the asesor sign-up', async () => {
    show()
    expect((await screen.findByRole('link', { name: /Mira cómo/ })).getAttribute('href')).toBe('/app/realtor-registration')
  })
  it('a browser that remembers the welcome shows the map alone', () => {
    localStorage.setItem(mod.WELCOME_SEEN_KEY, '1')
    show()
    expect(screen.getByText('map')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => {})
  })
  it('works when storage is blocked', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    show()
    expect(await screen.findByRole('dialog')).toBeTruthy()
    spy.mockRestore()
  })
})

describe('the welcome title follows the place the map opens on (ADR-096)', () => {
  it('names the place, in title case', () => {
    expect(mod.welcomeTitle('Lambayeque')).toBe('Las casas de Lambayeque, en un mapa.')
    expect(mod.welcomeTitle('LA LIBERTAD')).toBe('Las casas de La Libertad, en un mapa.')
    expect(mod.welcomeTitle('Madre de Dios')).toBe('Las casas de Madre de Dios, en un mapa.')
  })
  it('no place known: the same sentence without one', () => {
    expect(mod.welcomeTitle(null)).toBe('Las casas, en un mapa.')
  })
  it('the card says it', async () => {
    placeName = null
    show()
    expect(await screen.findByRole('dialog', { name: 'Las casas, en un mapa.' })).toBeTruthy()
    placeName = 'Lambayeque'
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

describe('LAND-W / LAND-M: the new landing (switch newLanding), computer and phone', () => {
  it('on a computer with the switch on, / is the new landing, before the map', () => {
    landing = true
    desktop = true
    show()
    expect(screen.getByText('new landing')).toBeTruthy()
    expect(screen.queryByText('map')).toBeNull()
  })
  it('on a phone with the switch on, / is the phone landing, before the map', async () => {
    landing = true
    desktop = false
    show()
    expect(await screen.findByText('phone landing')).toBeTruthy()
    expect(screen.queryByText('new landing')).toBeNull()
    expect(screen.queryByText('map')).toBeNull()
  })
  it('with the switch off nothing changes: the map as before', () => {
    desktop = false
    show()
    expect(screen.queryByText('new landing')).toBeNull()
    expect(screen.queryByText('phone landing')).toBeNull()
    expect(screen.getByText('map')).toBeTruthy()
  })
  it('still reading the newLanding switch: nothing yet', () => {
    landing = 'loading'
    const { container } = show()
    expect(container.textContent).toBe('')
  })
})
