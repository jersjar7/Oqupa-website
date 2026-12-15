// @vitest-environment jsdom
// DISC-11 — Ajustes (W-C3) with its left menu, Cambiar celular (W-C4),
// Cerrar sesión back to the map with a toast (W-C9), Eliminar la cuenta
// (W-I9) and Cuenta eliminada (W-I10). Behind the `webAccount` switch.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { AccountContext } from '@/app/features/account/accountContext'

const h = vi.hoisted(() => ({
  sw: true as boolean | 'loading',
  ctx: { kind: 'person' } as AccountContext | null,
  titular: false,
  auth: {
    firebaseUser: { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'password' }] } as unknown,
    user: {
      id: 'u1', name: 'Carmen Silva', email: 'carmen.silva@example.com', isPhoneVerified: true,
      contactInfo: { whatsappPhoneNumber: '+51900000101', countryCode: 'peru', preferredContactTimeSlot: 'anytime' },
    } as Record<string, unknown> | null,
    isLoading: false,
    isInitialized: true,
    refreshUser: vi.fn(async () => {}),
  },
  svc: {
    logout: vi.fn(),
    deleteAccount: vi.fn(),
    initializeRecaptcha: vi.fn(),
    cleanupRecaptcha: vi.fn(),
    sendPhoneVerificationCode: vi.fn(),
    verifyPhoneCode: vi.fn(),
    updateUserContactInfo: vi.fn(),
  },
  wa: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/app/features/whatsapp/whatsappService', () => ({ loadStatus: h.wa }))
vi.mock('@/services/phoneStepFailures', () => ({ reportPhoneStepFailure: vi.fn(async () => {}) }))
vi.mock('@/app/features/entrar/webAccount', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/webAccount')>()),
  useWebAccountState: () => h.sw,
  useWebAccount: () => h.sw === true,
}))
vi.mock('@/app/features/account/accountContext', async (orig) => ({
  ...(await orig<typeof import('@/app/features/account/accountContext')>()),
  useAccountContext: () => ({ on: true, ctx: h.ctx }),
}))
vi.mock('../titular', () => ({ useIsTitular: () => h.titular }))

const { default: AjustesPage } = await import('../AjustesPage')
const { default: CuentaEliminadaPage } = await import('../CuentaEliminadaPage')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname}</div>
}
function renderAt(path = '/ajustes') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/ajustes" element={<AjustesPage />} />
        <Route path="/cuenta-eliminada" element={<CuentaEliminadaPage />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  h.sw = true
  h.ctx = { kind: 'person' }
  h.titular = false
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.wa.mockReset().mockResolvedValue({ available: true, state: 'not_connected', phoneDisplay: null, launch: null })
  h.toast.success.mockReset()
  h.toast.error.mockReset()
  h.auth.firebaseUser = { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'password' }] }
  h.auth.user = {
    id: 'u1', name: 'Carmen Silva', email: 'carmen.silva@example.com', isPhoneVerified: true,
    contactInfo: { whatsappPhoneNumber: '+51900000101', countryCode: 'peru', preferredContactTimeSlot: 'anytime' },
  }
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)

describe('the switch', () => {
  it('off: Ajustes is the profile page, as before', () => {
    h.sw = false
    renderAt()
    expect(where()).toBe('/app/profile')
  })
  it('off: Cuenta eliminada is the map', () => {
    h.sw = false
    renderAt('/cuenta-eliminada')
    expect(where()).toBe('/explorar')
  })
  it('still reading: neither shows nor sends away', () => {
    h.sw = 'loading'
    renderAt()
    expect(where()).toBe('/ajustes')
    expect(screen.queryByText('Ajustes')).toBeNull()
  })
  it('signed out: the sign-in page', () => {
    h.auth.firebaseUser = null
    h.auth.user = null
    renderAt()
    expect(where()).toBe('/app/login')
  })
})

describe('Ajustes: cuenta', () => {
  it('the left menu holds every account page', () => {
    renderAt()
    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'Ajustes' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Cuenta', '/ajustes'],
      ['Notificaciones', '/app/notificaciones/ajustes'],
      ['Pagos', '/app/payments'],
      ['Ayuda', '/app/ayuda'],
    ])
    expect(within(nav).getByRole('link', { name: 'Cuenta' }).getAttribute('aria-current')).toBe('page')
  })
  it('name, phone (never in full), email and password', () => {
    renderAt()
    expect(screen.getByText('Carmen Silva', { selector: 'dd' })).toBeTruthy()
    expect(screen.getByText('+51 900 *** 101')).toBeTruthy()
    expect(screen.queryByText(/900000101|900 000 101/)).toBeNull()
    expect(screen.getByText('carmen.silva@example.com')).toBeTruthy()
    expect(screen.getByText('Contraseña')).toBeTruthy()
  })
  it('a Google or Apple account has no password row', () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: true, providerData: [{ providerId: 'google.com' }] }
    renderAt()
    expect(screen.queryByText('Contraseña')).toBeNull()
  })
})

describe('Cambiar celular', () => {
  async function openAndSend(digits = '900000102') {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar celular' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tu nuevo celular' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: digits } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar código' }))
    return dialog
  }
  it('sends a code to the new number, then links it and saves it', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockResolvedValue(undefined)
    h.svc.updateUserContactInfo.mockResolvedValue(undefined)
    await openAndSend()
    expect(h.svc.initializeRecaptcha).toHaveBeenCalledWith('ajustes-recaptcha')
    await waitFor(() => expect(h.svc.sendPhoneVerificationCode).toHaveBeenCalledWith('+51900000102'))
    const code = await screen.findByRole('dialog', { name: 'Escribe el código' })
    expect(code.textContent).toContain('+51 900 000 102')
    fireEvent.change(within(code).getByRole('textbox'), { target: { value: '123456' } })
    await waitFor(() => expect(h.svc.verifyPhoneCode).toHaveBeenCalledWith('ver-1', '123456'))
    await waitFor(() => expect(h.svc.updateUserContactInfo).toHaveBeenCalledWith('u1', expect.objectContaining({
      whatsappPhoneNumber: '+51900000102', countryCode: 'peru', preferredContactTimeSlot: 'anytime',
    })))
    expect(h.auth.refreshUser).toHaveBeenCalled()
  })
  it('a Peru number must be a mobile: nothing is sent', async () => {
    const dialog = await openAndSend('100000102')
    await waitFor(() => expect(dialog.textContent).toContain('Ingresa tu celular: 9 dígitos que empiezan con 9.'))
    expect(h.svc.sendPhoneVerificationCode).not.toHaveBeenCalled()
  })
  it('a wrong code is said, and nothing is saved', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockRejectedValue({ code: 'auth/invalid-verification-code' })
    await openAndSend()
    const code = await screen.findByRole('dialog', { name: 'Escribe el código' })
    fireEvent.change(within(code).getByRole('textbox'), { target: { value: '000000' } })
    await waitFor(() => expect(h.svc.verifyPhoneCode).toHaveBeenCalled())
    expect(h.svc.updateUserContactInfo).not.toHaveBeenCalled()
  })
  it('a number already on another account is refused in Spanish', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockRejectedValue({ code: 'auth/credential-already-in-use' })
    await openAndSend()
    const code = await screen.findByRole('dialog', { name: 'Escribe el código' })
    fireEvent.change(within(code).getByRole('textbox'), { target: { value: '123456' } })
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled())
    expect(h.svc.updateUserContactInfo).not.toHaveBeenCalled()
  })
})

describe('Cerrar sesión', () => {
  it('asks, signs out, lands on the map with a toast', async () => {
    h.svc.logout.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, cerrar sesión' }))
    await waitFor(() => expect(where()).toBe('/explorar'))
    expect(h.toast.success).toHaveBeenCalledWith('Cerraste sesión')
  })
})

describe('Eliminar la cuenta', () => {
  async function openDelete() {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    return screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
  }
  it('the same confirmation as the phone', async () => {
    const d = await openDelete()
    for (const t of ['Deja de verse', 'Tu perfil y tu cuenta', 'Las propiedades publicadas a tu nombre', 'Tus guardados y a quién sigues', 'Se queda', 'Algunos datos se guardan el tiempo que exige la ley.', 'No se puede deshacer.']) {
      expect(within(d).getByText(t)).toBeTruthy()
    }
    expect(within(d).getByRole('button', { name: 'No, volver' })).toBeTruthy()
  })
  it('No, volver: nothing is deleted', async () => {
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'No, volver' }))
    expect(h.svc.deleteAccount).not.toHaveBeenCalled()
  })
  it('deletes and lands on Cuenta eliminada; Ir al mapa', async () => {
    h.svc.deleteAccount.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    expect(screen.getByRole('heading', { name: 'Tu cuenta se eliminó' })).toBeTruthy()
    expect(screen.queryByText(/Plataforma empresarial/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Ir al mapa' }).getAttribute('href')).toBe('/explorar')
  })
  it('an asesor with WhatsApp connected sees the four Desconectar taps', async () => {
    h.wa.mockResolvedValue({ available: true, state: 'connected', phoneDisplay: '+51 900 000 101', launch: null })
    h.svc.deleteAccount.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    const d = await openDelete()
    await waitFor(() => expect(h.wa).toHaveBeenCalled())
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(steps).toEqual([
      'Abre WhatsApp Business. En Android, toca primero los tres puntos ⋮ arriba a la derecha. Luego toca «Ajustes».',
      'Toca «Cuenta».',
      'Toca «Plataforma empresarial».',
      'Toca «Desconectar».',
    ])
  })
  it('a failed delete is said and nothing moves', async () => {
    h.svc.deleteAccount.mockRejectedValue({ code: 'functions/internal' })
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    expect((await within(d).findByRole('alert')).textContent).toMatch(/no se borró nada/)
    expect(where()).toBe('/ajustes')
  })
  it('the titular of an inmobiliaria reads the hand-over rule in one line', async () => {
    h.ctx = { kind: 'member', inmId: 'sol', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
    h.titular = true
    const d = await openDelete()
    expect(within(d).getByText(/^Eres titular de Sol del Norte:/)).toBeTruthy()
  })
  it('an asesor of an inmobiliaria: what she published as it stays', async () => {
    h.ctx = { kind: 'member', inmId: 'sol', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    const d = await openDelete()
    expect(within(d).getByText('Lo publicado como Sol del Norte sigue con Sol del Norte')).toBeTruthy()
  })
})
