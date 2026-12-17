// @vitest-environment jsdom
// GAP-03 — PUBLICAR as a visitor opens «Entra para publicar» over the page
// (D16), with a draft it asks «Tienes un borrador» (D17); /publicar opened
// signed out does the same over the map. Switches off: as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, renderHook } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  switches: { publishWizard: true, webAccount: true } as Record<string, boolean>,
  auth: { firebaseUser: null as { uid: string } | null, isInitialized: true, isLoading: false },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => h.switches[n] === true,
  useCapabilitySwitchState: (n: string) => h.switches[n] === true,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth),
}))

const { PublicBottomTabs } = await import('@/app/components/shell/BottomTabs')
const { PublicarSignedOutDoor } = await import('../PublicarSignedOutDoor')
const { useEntrarStore } = await import('@/app/features/entrar/entrarStore')
const { usePublishResumeStore } = await import('../publishDoor')
const { useListingFormStore, setDraftAccount } = await import('@/stores/listingFormStore')
const { usePublishDoor, draftAnswered } = await import('../publishDoor')
const { PublishResumeHost } = await import('../DraftResumeDialog')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname}</div>
}
const where = () => screen.getByTestId('where').textContent

function tabs(signedIn: boolean) {
  return render(
    <MemoryRouter initialEntries={['/explorar']}>
      <Routes><Route path="*" element={<><PublicBottomTabs signedIn={signedIn} /><Where /></>} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  h.switches = { publishWizard: true, webAccount: true }
  h.auth.firebaseUser = null
  localStorage.clear()
  sessionStorage.clear()
  useListingFormStore.getState().reset()
  setDraftAccount(null)
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(() => {
  cleanup()
  act(() => { useEntrarStore.getState().closeEntrar(); usePublishResumeStore.getState().hide() })
})

describe('PUBLICAR in the tab bar', () => {
  it('a visitor: «Entra para publicar» over the page, nowhere else', () => {
    tabs(false)
    fireEvent.click(screen.getByRole('link', { name: 'Publicar' }))
    const s = useEntrarStore.getState()
    expect(s.isOpen).toBe(true)
    expect(s.contact?.title).toBe('Entra para publicar')
    expect(s.contact?.purpose).toBe('publish')
    expect(where()).toBe('/explorar')
  })
  it('a visitor with either switch off: the sign-in page, as before', () => {
    h.switches.webAccount = false
    tabs(false)
    fireEvent.click(screen.getByRole('link', { name: 'Publicar' }))
    expect(useEntrarStore.getState().isOpen).toBe(false)
    expect(where()).toBe('/app/login')
  })
  it('signed in with a draft: «Tienes un borrador» first', () => {
    h.auth.firebaseUser = { uid: 'u1' }
    useListingFormStore.getState().updateData({ propertyType: 'casa' })
    tabs(true)
    fireEvent.click(screen.getByRole('link', { name: 'Publicar' }))
    expect(usePublishResumeStore.getState().open).toBe(true)
    expect(where()).toBe('/explorar')
  })
  it('signed in, no draft: straight on, as before', () => {
    h.auth.firebaseUser = { uid: 'u1' }
    tabs(true)
    fireEvent.click(screen.getByRole('link', { name: 'Publicar' }))
    expect(usePublishResumeStore.getState().open).toBe(false)
    expect(where()).toBe('/app/listings/new')
  })
})

describe('/publicar opened signed out', () => {
  function openPublicar() {
    return render(
      <MemoryRouter initialEntries={['/publicar']}>
        <Routes>
          <Route path="/publicar" element={<PublicarSignedOutDoor><div>asistente de publicar</div></PublicarSignedOutDoor>} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
  }
  it('the map with the gate over it', () => {
    openPublicar()
    expect(where()).toBe('/explorar')
    expect(useEntrarStore.getState().contact?.title).toBe('Entra para publicar')
  })
  it('switches off: on to the sign-in guard, as before', () => {
    h.switches.publishWizard = false
    openPublicar()
    expect(screen.getByText('asistente de publicar')).toBeTruthy()
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
  it('signed in: Publicar itself', () => {
    h.auth.firebaseUser = { uid: 'u1' }
    openPublicar()
    expect(screen.getByText('asistente de publicar')).toBeTruthy()
  })
})

describe('a link that does not know the session (footer, hero)', () => {
  it('goes by the account the sign-in watcher told the draft store', () => {
    const { result } = renderHook(() => usePublishDoor(), { wrapper: ({ children }) => <MemoryRouter>{children}</MemoryRouter> })
    const e = { preventDefault: vi.fn() }
    expect(result.current(e)).toBe(true)
    expect(useEntrarStore.getState().contact?.purpose).toBe('publish')
    act(() => useEntrarStore.getState().closeEntrar())
    setDraftAccount('u1')
    expect(result.current({ preventDefault: vi.fn() })).toBe(false)
  })
})

describe('«Tienes un borrador» over the page', () => {
  function host() {
    return render(
      <MemoryRouter initialEntries={['/explorar']}>
        <Routes><Route path="*" element={<><PublishResumeHost /><Where /></>} /></Routes>
      </MemoryRouter>,
    )
  }
  it('Empezar otra drops the draft and opens Publicar, asked for', () => {
    setDraftAccount('u1')
    useListingFormStore.getState().updateData({ propertyType: 'casa', distrito: 'Castilla' })
    useListingFormStore.getState().setStep(3)
    act(() => usePublishResumeStore.getState().show())
    host()
    expect(screen.getByText('Casa en Castilla')).toBeTruthy()
    expect(screen.getByText('Vas en el paso 3 de 4')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Empezar otra' }))
    expect(where()).toBe('/publicar')
    const s = useListingFormStore.getState()
    expect(s.step).toBe(1)
    expect(s.data.propertyType).toBe('')
    expect(draftAnswered(s.publishId)).toBe(true)
    expect(usePublishResumeStore.getState().open).toBe(false)
  })
  it('SEGUIR DONDE QUEDÉ keeps it and opens Publicar on it', () => {
    useListingFormStore.getState().updateData({ propertyType: 'casa' })
    useListingFormStore.getState().setStep(2)
    act(() => usePublishResumeStore.getState().show())
    host()
    fireEvent.click(screen.getByRole('button', { name: 'Seguir donde quedé' }))
    expect(where()).toBe('/publicar')
    expect(useListingFormStore.getState().step).toBe(2)
    expect(draftAnswered(useListingFormStore.getState().publishId)).toBe(true)
  })
  it('an edit in progress is not a draft: nothing asked', () => {
    useListingFormStore.getState().updateData({ propertyType: 'casa' })
    useListingFormStore.setState({ isEditMode: true })
    h.auth.firebaseUser = { uid: 'u1' }
    tabs(true)
    fireEvent.click(screen.getByRole('link', { name: 'Publicar' }))
    expect(usePublishResumeStore.getState().open).toBe(false)
    useListingFormStore.setState({ isEditMode: false })
  })
})

describe('a session that ends while Publicar is open', () => {
  it('is Publicar\'s business: no gate, no move to the map', () => {
    h.auth.firebaseUser = { uid: 'u1' }
    const view = render(
      <MemoryRouter initialEntries={['/publicar']}>
        <Routes>
          <Route path="/publicar" element={<PublicarSignedOutDoor><div>asistente de publicar</div></PublicarSignedOutDoor>} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    h.auth.firebaseUser = null
    view.rerender(
      <MemoryRouter initialEntries={['/publicar']}>
        <Routes>
          <Route path="/publicar" element={<PublicarSignedOutDoor><div>asistente de publicar</div></PublicarSignedOutDoor>} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('asistente de publicar')).toBeTruthy()
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
})
