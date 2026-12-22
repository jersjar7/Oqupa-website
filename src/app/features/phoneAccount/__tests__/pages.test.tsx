// @vitest-environment jsdom
// VAR-04 — what the new addresses do. Written before the pages: the Tú tab opens
// /tu, /entrar is for protected links, /eliminar-cuenta asks to sign in first,
// and with the switch off every address goes to the page that existed before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const auth = { firebaseUser: null as unknown, user: null as unknown, isInitialized: true, isLoading: false }
const sw = { phoneAccount: true as boolean | 'loading' }
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => auth }))
vi.mock('../phoneAccount', async (orig) => ({
  ...(await orig<typeof import('../phoneAccount')>()),
  usePhoneAccountState: () => sw.phoneAccount,
  usePhoneAccount: () => sw.phoneAccount === true,
}))
vi.mock('@/app/features/entrar/EntrarModal', () => ({
  default: ({ page }: { page?: { returnTo: string; startOn?: string; inline?: boolean } }) => (
    <div data-testid="entrar-flow" data-return={page?.returnTo} data-start={page?.startOn ?? ''} data-inline={String(Boolean(page?.inline))} />
  ),
}))
vi.mock('@/app/features/ajustes/DeleteAccountModal', () => ({
  default: ({ asPage, email }: { asPage?: boolean; email?: string }) => <div data-testid="delete-page" data-page={String(Boolean(asPage))}>{email}</div>,
}))
vi.mock('@/app/features/account/accountContext', async (orig) => ({
  ...(await orig<typeof import('@/app/features/account/accountContext')>()),
  useAccountContext: () => ({ on: false, ctx: null, settled: true, ready: true }),
}))
vi.mock('@/app/features/ajustes/titular', () => ({ useIsTitular: () => false }))
vi.mock('@/app/features/notifications/useNotificationFeed', () => ({ useNotificationFeed: () => ({ unread: 2 }) }))
vi.mock('@/app/features/ajustes/useSignOutToMap', () => ({ useSignOutToMap: () => ({ ask: vi.fn(), dialog: null }) }))
vi.mock('@/services/authService', () => ({ authService: { redirectReturning: () => false } }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: () => true,
  useCapabilitySwitchState: () => true,
}))

import EntrarPage from '../EntrarPage'
import EliminarCuentaPage from '../EliminarCuentaPage'
import TuRoute from '../TuRoute'

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/entrar" element={<EntrarPage />} />
        <Route path="/crear-cuenta" element={<EntrarPage />} />
        <Route path="/eliminar-cuenta" element={<EliminarCuentaPage />} />
        <Route path="/tu" element={<TuRoute />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  auth.firebaseUser = null
  auth.user = null
  auth.isInitialized = true
  auth.isLoading = false
  sw.phoneAccount = true
})
afterEach(cleanup)

describe('/entrar', () => {
  it('shows the sign-in page to a visitor, with the way back from the address', () => {
    renderAt('/entrar?volver=%2Fpublicar')
    const flow = screen.getByTestId('entrar-flow')
    expect(flow.getAttribute('data-return')).toBe('/publicar')
    expect(flow.getAttribute('data-start')).toBe('providers')
  })
  it('never follows an address outside the site', () => {
    renderAt('/entrar?volver=https%3A%2F%2Fevil.example')
    expect(screen.getByTestId('entrar-flow').getAttribute('data-return')).toBe('/tu')
  })
  it('opens on the email step for ?correo=1, and on creating an account at /crear-cuenta', () => {
    renderAt('/entrar?correo=1')
    expect(screen.getByTestId('entrar-flow').getAttribute('data-start')).toBe('email')
    cleanup()
    renderAt('/crear-cuenta')
    expect(screen.getByTestId('entrar-flow').getAttribute('data-start')).toBe('signup')
  })
  it('sends someone already signed in straight on', () => {
    auth.firebaseUser = { uid: 'u' }
    renderAt('/entrar?volver=%2Fpublicar')
    expect(screen.getByTestId('where').textContent).toBe('/publicar')
  })
  it('goes to the sign-in page that existed while the switch is off', () => {
    sw.phoneAccount = false
    renderAt('/entrar?volver=%2Fpublicar')
    expect(screen.getByTestId('where').textContent).toBe('/app/login')
  })
})

describe('while she signs in on the page', () => {
  // The store reads her profile (isLoading) the moment Firebase says she is in;
  // the flow that is deciding where she goes next must not be unmounted by that.
  it('/entrar stays on screen', () => {
    auth.isLoading = true
    renderAt('/entrar')
    expect(screen.getByTestId('entrar-flow')).toBeTruthy()
  })
  it('the card on /tu stays on screen', () => {
    auth.isLoading = true
    renderAt('/tu')
    expect(screen.getByTestId('entrar-flow')).toBeTruthy()
  })
  it('only the very first read of the session is waited for', () => {
    auth.isInitialized = false
    renderAt('/entrar')
    expect(screen.queryByTestId('entrar-flow')).toBeNull()
  })
})

describe('/eliminar-cuenta', () => {
  it('asks a visitor to sign in first and comes back here', () => {
    renderAt('/eliminar-cuenta')
    // Landed on the sign-in page, whose way back is this page.
    expect(screen.getByTestId('entrar-flow').getAttribute('data-return')).toBe('/eliminar-cuenta')
  })
  it('shows Antes de eliminar tu cuenta, as a page, to a signed-in account', () => {
    auth.firebaseUser = { uid: 'u', email: 'carmen.silva@example.com' }
    auth.user = { uid: 'u', email: 'carmen.silva@example.com' }
    renderAt('/eliminar-cuenta')
    const page = screen.getByTestId('delete-page')
    expect(page.getAttribute('data-page')).toBe('true')
    expect(page.textContent).toBe('carmen.silva@example.com')
  })
  it('still asks to sign in while the switch is off (the Google Play link must work)', () => {
    sw.phoneAccount = false
    renderAt('/eliminar-cuenta')
    expect(screen.getByTestId('where').textContent).toBe('/app/login')
  })
})

describe('/tu', () => {
  it('is the menu: signed out, the sign-in card first, then the pages everyone may open', () => {
    renderAt('/tu')
    expect(screen.getByTestId('entrar-flow').getAttribute('data-inline')).toBe('true')
    for (const label of ['Ayuda', 'Libro de Reclamaciones', 'Términos y privacidad', 'Cookies']) {
      expect(screen.getByText(label)).toBeTruthy()
    }
    expect(screen.queryByText('Cerrar sesión')).toBeNull()
  })
  it('signed in: her own pages first, Cookies always, Cerrar sesión last', () => {
    auth.firebaseUser = { uid: 'u' }
    auth.user = { uid: 'u', name: 'Jorge Morales', email: 'j@example.com' }
    renderAt('/tu')
    const labels = screen.getAllByRole('listitem').map((li) => li.textContent?.replace(/\d+$/, ''))
    expect(labels.slice(0, 4)).toEqual(['Propiedades a tu cargo', 'Notificaciones', 'Pagos', 'Ajustes'])
    expect(labels).toContain('Cookies')
    expect(screen.getByText('Cerrar sesión')).toBeTruthy()
    expect(screen.getByLabelText('2 sin leer')).toBeTruthy()
  })
  it('goes to the map while the switch is off', () => {
    sw.phoneAccount = false
    renderAt('/tu')
    expect(screen.getByTestId('where').textContent).toBe('/explorar')
  })
})
