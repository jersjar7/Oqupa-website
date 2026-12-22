// @vitest-environment jsdom
// VAR-04 gate: /publicar signed out, at phone width with phoneAccount on, goes
// to /entrar and back. On a computer, or with the switch off, it is GAP-03's door.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({ account: true as boolean | 'loading', phone: true, wizard: true, web: true, open: vi.fn() }))
const auth = { firebaseUser: null as unknown, isInitialized: true, isLoading: false }
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => auth }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => (name === 'publishWizard' ? h.wizard : name === 'webAccount' ? h.web : true),
  useCapabilitySwitch: () => true,
}))
vi.mock('@/app/features/phoneAccount/phoneAccount', async (orig) => ({
  ...(await orig<typeof import('@/app/features/phoneAccount/phoneAccount')>()),
  usePhoneAccountState: () => h.account,
}))
vi.mock('@/app/components/shell/phoneShell', async (orig) => ({
  ...(await orig<typeof import('@/app/components/shell/phoneShell')>()),
  usePhoneWidth: () => h.phone,
}))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: { getState: () => ({ openEntrar: h.open }) } }))

import { PublicarSignedOutDoor } from '../PublicarSignedOutDoor'

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function show() {
  return render(
    <MemoryRouter initialEntries={['/publicar']}>
      <Routes>
        <Route path="/publicar" element={<PublicarSignedOutDoor><div>wizard</div></PublicarSignedOutDoor>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => { h.account = true; h.phone = true; h.wizard = true; h.web = true; h.open.mockReset(); auth.firebaseUser = null })

describe('PublicarSignedOutDoor with phoneAccount', () => {
  it('a phone goes to /entrar with Publicar as the way back', () => {
    show()
    expect(screen.getByTestId('where').textContent).toBe('/entrar?volver=%2Fpublicar')
    expect(h.open).not.toHaveBeenCalled()
  })
  it('a computer keeps the window over the map', () => {
    h.phone = false
    show()
    expect(h.open).toHaveBeenCalled()
    expect(screen.getByTestId('where').textContent).toBe('/explorar')
  })
  it('the switch off keeps the window over the map', () => {
    h.account = false
    show()
    expect(h.open).toHaveBeenCalled()
  })
  it('a signed-in account goes straight to the wizard', () => {
    auth.firebaseUser = { uid: 'u' }
    show()
    expect(screen.getByText('wizard')).toBeTruthy()
  })
})
