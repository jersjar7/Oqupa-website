// @vitest-environment jsdom
// GAP-03 — PUBLICAR as a visitor opens «Entra para publicar» over the page
// (D16), with a draft it asks «Tienes un borrador» (D17); /publicar opened
// signed out does the same over the map. Switches off: as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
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
const { useListingFormStore } = await import('@/stores/listingFormStore')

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
