// @vitest-environment jsdom
// DISC-11 — Ajustes (W-C3) with its left menu, Cambiar celular (W-C4),
// Cerrar sesión back to the map with a toast (W-C9), Eliminar la cuenta
// (W-I9) and Cuenta eliminada (W-I10). Behind the `webAccount` switch.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { AccountContext } from '@/app/features/account/accountContext'

const h = vi.hoisted(() => ({
  sw: true as boolean | 'loading',
  photo: false,
  ctx: { kind: 'person' } as AccountContext | null,
  titular: false as boolean | 'loading' | 'unknown',
  ready: true,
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
    markPhoneVerified: vi.fn(),
    linkedPhone: vi.fn(),
    accountGone: vi.fn(),
    confirmAppleBeforeDeletion: vi.fn(),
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
  useAccountContext: () => ({ on: true, ctx: h.ctx, ready: h.ready }),
}))
vi.mock('../titular', () => ({ useIsTitular: () => h.titular }))
// The delete button waits for the titularExit switch to settle. Without this mock the test
// read the real switch document: it settled on the Mac (Firebase configured) and stayed
// 'loading' on the CI runner, so the button never enabled (2026-12-17).
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitchState: () => false,
  // PRO-12: the profilePhoto switch, off unless a test turns it on.
  useCapabilitySwitch: (n: string) => n === 'profilePhoto' && h.photo,
}))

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
  h.photo = false
  h.ctx = { kind: 'person' }
  h.titular = false
  h.ready = true
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.wa.mockReset().mockResolvedValue({ available: true, state: 'not_connected', phoneDisplay: null, launch: null })
  h.toast.success.mockReset()
  h.toast.error.mockReset()
  h.svc.confirmAppleBeforeDeletion.mockResolvedValue({ proceed: true, revoked: false })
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
    expect(h.toast.success).toHaveBeenCalledWith('Cerraste sesión', expect.anything())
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
    // The dialog first asks whether WhatsApp is connected; on a slow CI runner the
    // default 1 s wait ran out before the move (2026-12-17), so wait for that and allow 5 s.
    await waitFor(() => expect(h.wa).toHaveBeenCalled())
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'), { timeout: 5000 })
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
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'), { timeout: 5000 })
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

// Hostile review, round 1 (2026-12-14): M1–M4, L7, L8.
describe('review round 1', () => {
  async function openDelete() {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    return screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
  }
  it('M1: an account whose email is not confirmed goes through the steps, never to Ajustes', () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: false, providerData: [{ providerId: 'password' }] }
    renderAt()
    expect(where()).toBe('/app/verify')
  })
  it('M1: an account with no name goes through the steps', () => {
    h.auth.user = { ...(h.auth.user as Record<string, unknown>), name: '  ' }
    renderAt()
    expect(where()).toBe('/app/verify')
  })
  it('M3: while it is not yet known whether she belongs to an inmobiliaria, Eliminar waits', async () => {
    h.ready = false
    h.ctx = null
    const d = await openDelete()
    expect(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    expect(h.svc.deleteAccount).not.toHaveBeenCalled()
  })
  it('M3: while the titular is being read, Eliminar waits', async () => {
    h.ctx = { kind: 'member', inmId: 'sol', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
    h.titular = 'loading'
    const d = await openDelete()
    expect(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    expect(h.svc.deleteAccount).not.toHaveBeenCalled()
  })
  it('M3: the inmobiliaria could not be read: the hand-over rule is still said, as a condition', async () => {
    h.ctx = null
    h.ready = true
    const d = await openDelete()
    expect(within(d).getByText(/^Si eres titular de una inmobiliaria,/)).toBeTruthy()
    expect(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }).getAttribute('aria-disabled')).toBeNull()
  })
  it('M3: the titular could not be read: the rule is said for her inmobiliaria', async () => {
    h.ctx = { kind: 'member', inmId: 'sol', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
    h.titular = 'unknown'
    const d = await openDelete()
    expect(within(d).getByText(/^Si eres titular de Sol del Norte,/)).toBeTruthy()
  })
  it('M4: the number is confirmed but the profile save fails: said apart, saved again without a new code', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockResolvedValue(undefined)
    h.svc.updateUserContactInfo.mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValueOnce(undefined)
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar celular' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tu nuevo celular' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '900000102' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar código' }))
    const code = await screen.findByRole('dialog', { name: 'Escribe el código' })
    fireEvent.change(within(code).getByRole('textbox'), { target: { value: '123456' } })
    const saving = await screen.findByRole('dialog', { name: 'Falta guardar tu número' })
    expect(saving.textContent).toContain('Tu número quedó confirmado')
    fireEvent.click(within(saving).getByRole('button', { name: 'Intentar de nuevo' }))
    await waitFor(() => expect(h.svc.updateUserContactInfo).toHaveBeenCalledTimes(2))
    expect(h.svc.verifyPhoneCode).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Cambiaste tu celular', expect.anything()))
  })
  // COV-07 — w-x-phonechange-save (C38) as drawn: the drawing's two sentences,
  // and a second failure says «Todavía no se pudo guardar…» on a red line with its (!).
  it('COV-07: the save step reads as drawn and a failed retry shows the red line', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockResolvedValue(undefined)
    h.svc.updateUserContactInfo.mockRejectedValue({ code: 'unavailable' })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar celular' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tu nuevo celular' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '900000102' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar código' }))
    const code = await screen.findByRole('dialog', { name: 'Escribe el código' })
    fireEvent.change(within(code).getByRole('textbox'), { target: { value: '123456' } })
    const saving = await screen.findByRole('dialog', { name: 'Falta guardar tu número' })
    expect(within(saving).getByText('Tu número quedó confirmado, pero no pudimos guardarlo en tu perfil. No necesitas otro código.')).toBeTruthy()
    fireEvent.click(within(saving).getByRole('button', { name: 'Intentar de nuevo' }))
    const line = await within(saving).findByRole('alert')
    expect(line.textContent).toBe('Todavía no se pudo guardar. Revisa tu conexión e inténtalo de nuevo.')
    expect(line.querySelector('svg')).toBeTruthy()
    expect(h.svc.verifyPhoneCode).toHaveBeenCalledTimes(1)
  })
  it('L7: a failed resend is said on the code step', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValueOnce('ver-1').mockRejectedValueOnce({ code: 'auth/too-many-requests' })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar celular' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tu nuevo celular' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '900000102' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar código' }))
    await screen.findByRole('dialog', { name: 'Escribe el código' })
    try {
      // The resend countdown starts after the code step mounts; on a slow CI machine a single
      // advance could land before it. Keep advancing until the link appears.
      // Query the live dialog each time: the code step re-renders its dialog node, and its
      // one-minute wait can start a beat after the dialog appears — advance until the link shows.
      const live = () => screen.getByRole('dialog', { name: 'Escribe el código' })
      let noLlego: HTMLElement | null = null
      for (let i = 0; i < 5 && !noLlego; i++) {
        await act(async () => { vi.advanceTimersByTime(61_000) })
        noLlego = within(live()).queryByRole('button', { name: '¿No te llegó el código?' })
      }
      fireEvent.click(noLlego!)
      fireEvent.click(await within(live()).findByRole('button', { name: 'Enviar otro' }))
      await waitFor(() => expect(h.svc.sendPhoneVerificationCode).toHaveBeenCalledTimes(2))
      expect(await within(live()).findByRole('alert')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
  it('L8: Eliminar pressed before the WhatsApp answer arrives still shows the Desconectar taps', async () => {
    let answer: (v: unknown) => void = () => {}
    h.wa.mockReturnValue(new Promise((r) => { answer = r }))
    h.svc.deleteAccount.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    answer({ available: true, state: 'connected', phoneDisplay: null, launch: null })
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    expect(screen.getByText('Toca «Desconectar».')).toBeTruthy()
  })
})

describe('review round 1, M1 (the window itself)', () => {
  it('Cambiar celular sends nothing for an account whose email is not confirmed', async () => {
    const { default: ChangePhoneModal } = await import('../ChangePhoneModal')
    h.auth.firebaseUser = { uid: 'u1', emailVerified: false, providerData: [{ providerId: 'password' }] }
    render(<MemoryRouter><ChangePhoneModal open onClose={() => {}} /></MemoryRouter>)
    const dialog = await screen.findByRole('dialog', { name: 'Tu nuevo celular' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '900000102' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar código' }))
    await waitFor(() => expect(dialog.textContent).toContain('Primero confirma tu correo.'))
    expect(h.svc.sendPhoneVerificationCode).not.toHaveBeenCalled()
  })
})

// Hostile review round 2.
describe('review round 2', () => {
  beforeEach(() => { try { localStorage.clear() } catch { /* none */ } })
  async function toCode(digits = '900000102') {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar celular' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tu nuevo celular' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: digits } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar código' }))
    const code = await screen.findByRole('dialog', { name: 'Escribe el código' })
    fireEvent.change(within(code).getByRole('textbox'), { target: { value: '123456' } })
  }
  it('M1: the number linked but the "confirmed" mark failed: the save step, which finishes both, no new code', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockRejectedValue({ code: 'unavailable' })
    h.svc.linkedPhone.mockReturnValue('+51900000102')
    h.svc.markPhoneVerified.mockResolvedValue(undefined)
    h.svc.updateUserContactInfo.mockResolvedValue(undefined)
    await toCode()
    const saving = await screen.findByRole('dialog', { name: 'Falta guardar tu número' })
    fireEvent.click(within(saving).getByRole('button', { name: 'Intentar de nuevo' }))
    await waitFor(() => expect(h.svc.markPhoneVerified).toHaveBeenCalled())
    await waitFor(() => expect(h.svc.updateUserContactInfo).toHaveBeenCalledWith('u1', expect.objectContaining({ whatsappPhoneNumber: '+51900000102' })))
    expect(h.svc.verifyPhoneCode).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Cambiaste tu celular', expect.anything()))
  })
  it('M1: a failure before the number linked is said as before', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockRejectedValue({ code: 'auth/network-request-failed' })
    h.svc.linkedPhone.mockReturnValue('+51900000101')
    await toCode()
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled())
    expect(screen.queryByRole('dialog', { name: 'Falta guardar tu número' })).toBeNull()
  })
  it('M1: a save left for later comes back the next time Ajustes opens, still without a code', async () => {
    h.svc.sendPhoneVerificationCode.mockResolvedValue('ver-1')
    h.svc.verifyPhoneCode.mockResolvedValue(undefined)
    h.svc.updateUserContactInfo.mockRejectedValue({ code: 'unavailable' })
    await toCode()
    const saving = await screen.findByRole('dialog', { name: 'Falta guardar tu número' })
    fireEvent.click(within(saving).getByRole('button', { name: 'Ahora no' }))
    cleanup()
    h.svc.linkedPhone.mockReturnValue('+51900000102')
    h.svc.updateUserContactInfo.mockReset().mockResolvedValue(undefined)
    h.svc.markPhoneVerified.mockResolvedValue(undefined)
    renderAt()
    const again = await screen.findByRole('dialog', { name: 'Falta guardar tu número' })
    fireEvent.click(within(again).getByRole('button', { name: 'Intentar de nuevo' }))
    await waitFor(() => expect(h.svc.updateUserContactInfo).toHaveBeenCalledWith('u1', expect.objectContaining({ whatsappPhoneNumber: '+51900000102' })))
  })
  it('M2: the deletion call times out but the account is gone: Cuenta eliminada', async () => {
    h.svc.deleteAccount.mockRejectedValue({ code: 'functions/deadline-exceeded' })
    h.svc.accountGone.mockResolvedValue(true)
    h.svc.logout.mockResolvedValue(undefined)
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    const d = await screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    expect(h.svc.logout).toHaveBeenCalled()
  })
  it('M2: times out and the account is still there: the error, as before', async () => {
    h.svc.deleteAccount.mockRejectedValue({ code: 'functions/deadline-exceeded' })
    h.svc.accountGone.mockResolvedValue(false)
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    const d = await screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    expect(await within(d).findByRole('alert')).toBeTruthy()
    expect(where()).toBe('/ajustes')
  })
  it('L4: while waiting, the button says why', async () => {
    h.ready = false
    h.ctx = null
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    const d = await screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
    expect(within(d).getByText('Revisando tu cuenta…')).toBeTruthy()
  })
  it('L5: a confirmed number from another country is never "Sin confirmar"', () => {
    h.auth.user = { ...(h.auth.user as Record<string, unknown>), contactInfo: { whatsappPhoneNumber: '+34612345678', countryCode: 'spain' } }
    renderAt()
    expect(screen.queryByText('Sin confirmar')).toBeNull()
    expect(screen.getByText('+34612 *** 678')).toBeTruthy()
  })
})

// Hostile review round 3.
describe('review round 3', () => {
  beforeEach(() => { try { localStorage.clear() } catch { /* none */ } })
  it('#1 a time-out with the account still there: the deletion is asked once more before any error', async () => {
    h.svc.deleteAccount.mockRejectedValueOnce({ code: 'functions/deadline-exceeded' }).mockImplementationOnce(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    h.svc.accountGone.mockResolvedValue(false)
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    const d = await screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    expect(h.svc.deleteAccount).toHaveBeenCalledTimes(2)
  })
  it('#2 a pending save already finished elsewhere: no window once the profile shows the number', async () => {
    localStorage.setItem('oqupa.pendingPhoneSave.u1', JSON.stringify({ e164: '+51900000101', mark: false }))
    h.svc.linkedPhone.mockReturnValue('+51900000101')
    renderAt()
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('dialog', { name: 'Falta guardar tu número' })).toBeNull()
    expect(localStorage.getItem('oqupa.pendingPhoneSave.u1')).toBeNull()
  })
  it('#2 the profile still loading: the check waits for it, then finds nothing to do', async () => {
    localStorage.setItem('oqupa.pendingPhoneSave.u1', JSON.stringify({ e164: '+51900000101', mark: false }))
    h.svc.linkedPhone.mockReturnValue('+51900000101')
    const profile = h.auth.user
    h.auth.isLoading = true
    h.auth.user = null
    const tree = (n: number) => (
      <MemoryRouter initialEntries={['/ajustes']}>
        <Routes><Route path="/ajustes" element={<AjustesPage key="a" data-n={n} />} /><Route path="*" element={<div />} /></Routes>
      </MemoryRouter>
    )
    const r = render(tree(1))
    await new Promise((res) => setTimeout(res, 20))
    h.auth.isLoading = false
    h.auth.user = profile
    r.rerender(tree(2))
    await screen.findByRole('heading', { level: 1, name: 'Ajustes' })
    await new Promise((res) => setTimeout(res, 20))
    expect(screen.queryByRole('dialog', { name: 'Falta guardar tu número' })).toBeNull()
  })
})

describe('design review round 1', () => {
  it('every Cambiar sits centred in its row (a flex box, not a bare inline link)', () => {
    renderAt()
    for (const n of ['Cambiar nombre', 'Cambiar correo', 'Cambiar contraseña', 'Cambiar celular']) {
      expect(screen.getByRole(n === 'Cambiar celular' ? 'button' : 'link', { name: n }).className).toMatch(/inline-flex/)
    }
  })
  it('the left menu wraps on a phone instead of cutting the last tab', () => {
    renderAt()
    expect(screen.getByRole('navigation', { name: 'Ajustes' }).className).toMatch(/flex-wrap/)
  })
  it('the delete window is wide enough for its two lists', async () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    const d = await screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
    expect(d.className).toMatch(/max-w-\[560px\]/)
  })
  it('the WhatsApp card title is a serif heading', async () => {
    h.wa.mockResolvedValue({ available: true, state: 'connected', phoneDisplay: null, launch: null })
    h.svc.deleteAccount.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    const d = await screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
    await waitFor(() => expect(h.wa).toHaveBeenCalled())
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    const title = await screen.findByRole('heading', { name: 'Desconecta Oqupa de tu WhatsApp Business' })
    expect(title.className).toMatch(/font-serif/)
    expect(title.className).toMatch(/text-\[20px\]/)
  })
})

describe('design review round 2', () => {
  it('Cerraste sesión is the concept C9 toast: ink, white text, no rich colours, no ✕', async () => {
    h.svc.logout.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, cerrar sesión' }))
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled())
    const opts = h.toast.success.mock.calls[0]![1] as { richColors?: boolean; closeButton?: boolean; style?: Record<string, string> }
    expect(opts).toMatchObject({ richColors: false, closeButton: false })
    expect(opts.style).toMatchObject({ background: 'var(--color-ink)', color: 'var(--color-white, #fff)' })
  })
  it('the delete window gives Deja de verse the wider column', async () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    const d = await screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
    expect(within(d).getByText('Deja de verse').closest('.grid')!.className).toMatch(/sm:grid-cols-\[3fr_2fr\]/)
  })
})

// ACC-17e — an Apple-signed-in account: Apple asks again before the deletion.
describe('Eliminar la cuenta with Apple', () => {
  async function openDelete() {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar cuenta' }))
    return screen.findByRole('dialog', { name: 'Antes de eliminar tu cuenta' })
  }
  it('Apple is asked first, then the account is deleted', async () => {
    h.svc.confirmAppleBeforeDeletion.mockResolvedValue({ proceed: true, revoked: true })
    h.svc.deleteAccount.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    expect(h.svc.confirmAppleBeforeDeletion).toHaveBeenCalledOnce()
    expect(h.svc.confirmAppleBeforeDeletion.mock.invocationCallOrder[0]!).toBeLessThan(h.svc.deleteAccount.mock.invocationCallOrder[0]!)
  })
  it('Apple is asked straight from the press, before anything else is awaited (Safari blocks a late window)', async () => {
    h.wa.mockReturnValue(new Promise(() => {}))
    h.svc.confirmAppleBeforeDeletion.mockReturnValue(new Promise(() => {}))
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    expect(h.svc.confirmAppleBeforeDeletion).toHaveBeenCalledOnce()
  })
  it('a cancelled Apple re-prompt: nothing is deleted, a calm line says so', async () => {
    const APPLE_CANCELLED = 'No se eliminó tu cuenta. Para eliminarla, confirma con Apple que eres tú.'
    h.svc.confirmAppleBeforeDeletion.mockResolvedValue({ proceed: false, message: APPLE_CANCELLED })
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    expect((await within(d).findByRole('status')).textContent).toBe(APPLE_CANCELLED)
    expect(within(d).queryByRole('alert')).toBeNull()
    expect(h.svc.deleteAccount).not.toHaveBeenCalled()
    expect(where()).toBe('/ajustes')
    // She can press again — ALN-05 (w-delete-apple): the one main button now says CONFIRMAR CON APPLE.
    expect(within(d).getByRole('button', { name: 'Confirmar con Apple' }).getAttribute('aria-disabled')).toBeNull()
  })
  it('ALN-05: after a stop the line sits in a yellow card, the bypass is a quiet link inside it, and the one main button is CONFIRMAR CON APPLE', async () => {
    const APPLE_CANCELLED = 'No se eliminó tu cuenta. Para eliminarla, confirma con Apple que eres tú.'
    h.svc.confirmAppleBeforeDeletion.mockResolvedValue({ proceed: false, message: APPLE_CANCELLED })
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    const card = await within(d).findByTestId('apple-notice')
    expect(card.className).toContain('bg-yellow-soft')
    expect(within(card).getByRole('status').textContent).toBe(APPLE_CANCELLED)
    const link = within(card).getByRole('button', { name: 'Eliminar sin confirmar con Apple' })
    // A link, not a button's weight: no fill, underlined, smaller than the line.
    expect(link.className).toContain('underline')
    expect(link.className).not.toMatch(/\bbg-/)
    expect(within(d).queryByRole('button', { name: 'Eliminar mi cuenta' })).toBeNull()
    // Pressing it asks Apple again.
    fireEvent.click(within(d).getByRole('button', { name: 'Confirmar con Apple' }))
    await waitFor(() => expect(h.svc.confirmAppleBeforeDeletion).toHaveBeenCalledTimes(2))
    expect(h.svc.confirmAppleBeforeDeletion).toHaveBeenLastCalledWith(undefined)
  })
  it('review #2/#3: after Apple stops it, «Eliminar sin confirmar con Apple» deletes without asking Apple', async () => {
    h.svc.confirmAppleBeforeDeletion.mockResolvedValueOnce({ proceed: false, message: 'No se eliminó tu cuenta. Para eliminarla, confirma con Apple que eres tú.' })
    h.svc.deleteAccount.mockImplementation(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    const d = await openDelete()
    expect(within(d).queryByRole('button', { name: 'Eliminar sin confirmar con Apple' })).toBeNull()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    fireEvent.click(await within(d).findByRole('button', { name: 'Eliminar sin confirmar con Apple' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    expect(h.svc.confirmAppleBeforeDeletion).toHaveBeenLastCalledWith({ skipApple: true })
  })
  it('the server timing out asks Apple only once', async () => {
    h.svc.deleteAccount.mockRejectedValueOnce({ code: 'functions/deadline-exceeded' }).mockImplementationOnce(async () => { h.auth.firebaseUser = null; h.auth.user = null })
    h.svc.accountGone.mockResolvedValue(false)
    const d = await openDelete()
    fireEvent.click(within(d).getByRole('button', { name: 'Eliminar mi cuenta' }))
    await waitFor(() => expect(where()).toBe('/cuenta-eliminada'))
    expect(h.svc.confirmAppleBeforeDeletion).toHaveBeenCalledOnce()
  })
})

describe('PRO-12: Cambiar foto', () => {
  it('profilePhoto off: Cambiar foto goes to Mi perfil and the avatar reads photoUrl only, as before', () => {
    h.auth.user = { ...h.auth.user!, photoKey: 'user-photos/u1/1.webp' }
    renderAt()
    expect(screen.getByRole('link', { name: 'Cambiar foto' }).getAttribute('href')).toBe('/app/profile')
    expect(document.querySelector('img')).toBeNull()
  })

  it('profilePhoto on: Cambiar foto opens Nombre y foto and the avatar shows the saved key', () => {
    h.photo = true
    h.auth.user = { ...h.auth.user!, photoKey: 'user-photos/u1/1.webp' }
    renderAt()
    expect(screen.getByRole('link', { name: 'Cambiar foto' }).getAttribute('href')).toBe('/ajustes/nombre-y-foto')
    expect(document.querySelector('img')?.getAttribute('src')).toContain('user-photos/u1/1.webp')
  })
})
