// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  door: vi.fn(() => false),
  stop: vi.fn(),
  mount: vi.fn(),
  user: null as null | { uid: string },
  web: false,
  openEntrar: vi.fn(),
}))
h.mount.mockImplementation(() => h.stop)

vi.mock('../engine/runtime.js', () => ({ mount: h.mount }))
vi.mock('@/app/features/publicar/publishDoor', () => ({ usePublishDoor: () => h.door }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ firebaseUser: h.user, isInitialized: true }) }))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccount: () => h.web }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: { openEntrar: () => void }) => unknown) => sel({ openEntrar: h.openEntrar }) }))
vi.mock('@/components/layout/Header', () => ({ AuthBlock: () => <div data-testid="auth-block" /> }))

const { default: Landing56 } = await import('../Landing56')

const Where = () => <div data-testid="where">{useLocation().pathname}</div>
const open = () => render(
  <MemoryRouter initialEntries={['/']}>
    <Routes><Route path="/" element={<Landing56 />} /><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  cleanup(); vi.clearAllMocks(); h.user = null; h.web = false; h.door.mockReturnValue(false)
  document.head.querySelectorAll('script[type="application/ld+json"]').forEach((n) => n.remove())
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia
})

describe('the 3D landing, without any WebGL (jsdom has none)', () => {
  it('draws its headline and its words as real HTML', () => {
    open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('El hogar del mercado inmobiliario.')
    expect(screen.getByText('Encuentra propiedades de distintas inmobiliarias, asesores y propietarios en un solo lugar.')).toBeTruthy()
  })
  it('starts in the calm version when there is no graphics chip, so the page never changes shape later', () => {
    open()
    expect(screen.getByTestId('landing56').className).toContain('calma')
  })
  it('hands its scroll director the same decision, and gives everything back on leaving', async () => {
    const { unmount } = open()
    await waitFor(() => expect(h.mount).toHaveBeenCalledTimes(1))
    expect(h.mount.mock.calls[0]?.[1]).toEqual({ calm: true })
    unmount()
    expect(h.stop).toHaveBeenCalled()
  })
  it('reduced motion is calm too, even with a graphics chip', () => {
    window.matchMedia = ((q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia
    HTMLCanvasElement.prototype.getContext = (() => ({ getExtension: () => null, getParameter: () => 'Apple M2' })) as never
    open()
    expect(screen.getByTestId('landing56').className).toContain('calma')
  })
  it('sets the title, description and the organisation for search engines, and takes them away again', () => {
    const { unmount } = open()
    expect(document.title).toBe('Oqupa · El hogar del mercado inmobiliario')
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toContain('distintas inmobiliarias')
    expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://oqupa.com')
    const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}')
    expect(ld['@type']).toBe('Organization')
    expect(JSON.stringify(ld)).not.toMatch(/Piura/)
    unmount()
    expect(document.querySelector('script[type="application/ld+json"]')).toBeNull()
  })
})

describe('buttons and links go to the real screens', () => {
  it('Explorar (top bar) opens the real map', () => {
    open()
    fireEvent.click(screen.getAllByRole('link', { name: 'Explorar' })[0] as HTMLElement)
    expect(screen.getByTestId('where').textContent).toBe('/explorar')
  })
  it('a route link inside the page is routed, not reloaded', () => {
    open()
    fireEvent.click(screen.getByRole('link', { name: 'Crear mi página' }))
    expect(screen.getByTestId('where').textContent).toBe('/app/pagina')
  })
  it('the store badges open the stores', () => {
    open()
    expect(screen.getAllByRole('link', { name: 'App Store' })[0]?.getAttribute('href')).toBe('https://apps.apple.com/app/id6758535934')
    expect(screen.getAllByRole('link', { name: 'Google Play' })[0]?.getAttribute('href')).toContain('play.google.com')
  })
  it('PUBLICAR asks the publish door first (draft question, sign-in gate), as the site\'s own button does', () => {
    h.door.mockReturnValue(true)
    open()
    fireEvent.click(screen.getByRole('link', { name: 'Publicar' }))
    expect(h.door).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('where')).toBeNull()
  })
  it('PUBLICAR with nothing to ask goes to sign-in for a visitor and to the wizard when signed in', () => {
    open()
    fireEvent.click(document.querySelector('main [data-act="publicar"]') as HTMLElement)
    expect(screen.getByTestId('where').textContent).toBe('/app/login')
    cleanup(); h.user = { uid: 'u1' }
    open()
    fireEvent.click(document.querySelector('main [data-act="publicar"]') as HTMLElement)
    expect(screen.getByTestId('where').textContent).toBe('/app/listings/new')
  })
  it('ENTRAR: the sign-in page, or the Entrar window when the website account is on; the account menu once signed in', () => {
    open()
    fireEvent.click(screen.getAllByRole('link', { name: 'Entrar' })[0] as HTMLElement)
    expect(screen.getByTestId('where').textContent).toBe('/app/login')
    cleanup(); h.web = true
    open()
    fireEvent.click(screen.getAllByRole('button', { name: 'Entrar' })[0] as HTMLElement)
    expect(h.openEntrar).toHaveBeenCalled()
    cleanup(); h.user = { uid: 'u1' }
    open()
    expect(screen.getAllByTestId('auth-block').length).toBeGreaterThan(0)
  })
  it('a link with Ctrl held keeps the browser\'s own behaviour', () => {
    open()
    fireEvent.click(screen.getAllByRole('link', { name: 'Explorar propiedades' })[0] as HTMLElement, { ctrlKey: true })
    expect(screen.queryByTestId('where')).toBeNull()
  })
})
