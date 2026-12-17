// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'

// ONB-04 — the code step's drawn states in «Tu celular» over the listing
// (switch webContactStates, passed in as `states`): w-phone2-expired (B27),
// w-phone2-toomany (B28) and w-phone-taken (C59). Off, the window is exactly
// DISC-21's (ContactPhoneWindow.test).

const { send, verify, initRecaptcha, cleanupRecaptcha, updateContact, refreshUser, markVerified } = vi.hoisted(() => ({
  send: vi.fn(),
  verify: vi.fn(),
  initRecaptcha: vi.fn(),
  cleanupRecaptcha: vi.fn(),
  updateContact: vi.fn(),
  refreshUser: vi.fn(),
  markVerified: vi.fn(),
}))

vi.mock('@/services/authService', () => ({
  authService: {
    sendPhoneVerificationCode: send,
    verifyPhoneCode: verify,
    initializeRecaptcha: initRecaptcha,
    cleanupRecaptcha,
    updateUserContactInfo: updateContact,
    markPhoneVerified: markVerified,
    linkedPhone: () => null,
  },
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({ firebaseUser: { uid: 'u1' }, user: null, refreshUser }),
}))
vi.mock('@/services/phoneStepFailures', () => ({ reportPhoneStepFailure: vi.fn() }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { phoneCodeSent: 'phone_code_sent', phoneVerified: 'phone_verified' },
  logContactGateStep: vi.fn(),
}))
vi.mock('@/lib/firebase', () => ({ analytics: {}, auth: {}, db: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import ContactPhoneWindow from '../ContactPhoneWindow'
import { SUPPORT_WHATSAPP_URL } from '@/app/features/help/HelpOptions'

beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  send.mockResolvedValue('ver-1')
  updateContact.mockResolvedValue(undefined)
  refreshUser.mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function typeWrongCode(failure: unknown, opts: { states?: boolean; onUseOtherAccount?: () => void } = {}) {
  verify.mockRejectedValue(failure)
  render(
    <ContactPhoneWindow
      open
      onClose={vi.fn()}
      onVerified={vi.fn()}
      states={opts.states ?? true}
      onUseOtherAccount={opts.onUseOtherAccount}
    />,
  )
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '900000101' } })
  fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
  await screen.findByRole('heading', { name: 'Escribe el código' })
  fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '481920' } })
}

async function waitOutCooldown() {
  for (let i = 0; i < 31; i++) await act(async () => { vi.advanceTimersByTime(1000) })
}

describe('w-phone2-expired', () => {
  it('says the drawn words under the code, which stays, and never the old «Código expirado…»', async () => {
    await typeWrongCode({ code: 'auth/code-expired' })
    expect(await screen.findByText('Este código ya venció. Pide uno nuevo.')).toBeTruthy()
    expect(screen.queryByText(/Código expirado/)).toBeNull()
    const field = screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement
    expect(field.value).toBe('481920')
    expect(field.readOnly).toBe(true)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('button', { name: 'Cambiar número' })).toBeTruthy()
  })

  it('the session that held the code expiring reads the same', async () => {
    await typeWrongCode({ code: 'auth/session-expired' })
    expect(await screen.findByText('Este código ya venció. Pide uno nuevo.')).toBeTruthy()
  })

  it('ENVIAR OTRO CÓDIGO sends a new one to the same number, once the wait between sends is over', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await typeWrongCode({ code: 'auth/code-expired' })
    await screen.findByText('Este código ya venció. Pide uno nuevo.')
    await waitOutCooldown()
    send.mockResolvedValueOnce('ver-2')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar otro código' }))
    await act(async () => {})
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith('+51900000101')
    // A fresh code step: the field empty, the state gone.
    expect(screen.queryByText('Este código ya venció. Pide uno nuevo.')).toBeNull()
    expect((screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement).value).toBe('')
  })

  it('hostile r1 #2: ENVIAR OTRO CÓDIGO arms a fresh reCAPTCHA before sending', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await typeWrongCode({ code: 'auth/code-expired' })
    await screen.findByText('Este código ya venció. Pide uno nuevo.')
    await waitOutCooldown()
    cleanupRecaptcha.mockClear()
    initRecaptcha.mockClear()
    const order: string[] = []
    cleanupRecaptcha.mockImplementation(() => order.push('cleanup'))
    initRecaptcha.mockImplementation(() => order.push('init'))
    send.mockImplementationOnce(async () => { order.push('send'); return 'ver-2' })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar otro código' }))
    await act(async () => {})
    expect(order).toEqual(['cleanup', 'init', 'send'])
  })

  it('the new code is checked against the new send', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await typeWrongCode({ code: 'auth/code-expired' })
    await screen.findByText('Este código ya venció. Pide uno nuevo.')
    await waitOutCooldown()
    send.mockResolvedValueOnce('ver-2')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar otro código' }))
    await act(async () => {})
    verify.mockResolvedValue(undefined)
    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '123456' } })
    await act(async () => {})
    expect(verify).toHaveBeenLastCalledWith('ver-2', '123456')
  })

  it('Cambiar número goes back to the number', async () => {
    await typeWrongCode({ code: 'auth/code-expired' })
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar número' }))
    expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
  })

  it('a refused resend says why on the number step', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await typeWrongCode({ code: 'auth/code-expired' })
    await screen.findByText('Este código ya venció. Pide uno nuevo.')
    await waitOutCooldown()
    send.mockRejectedValueOnce({ code: 'auth/network-request-failed' })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar otro código' }))
    await act(async () => {})
    expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
    expect(screen.getByText(/Error de conexión a internet/)).toBeTruthy()
  })

  it('off, the old sentence stays', async () => {
    await typeWrongCode({ code: 'auth/code-expired' }, { states: false })
    expect(await screen.findByText(/Código expirado/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Enviar otro código' })).toBeNull()
  })
})

describe('w-phone2-toomany', () => {
  it('turns the button off, clears and locks the code, and says nothing was lost', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await typeWrongCode({ code: 'auth/too-many-requests' })
    expect(await screen.findByText('Demasiados intentos. Espera unos minutos antes de intentar de nuevo.')).toBeTruthy()
    expect(screen.getByText('Tu número no cambió y no perdiste nada. Vuelve a esta ventana en unos minutos.')).toBeTruthy()
    const field = screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement
    expect(field.value).toBe('')
    expect(field.readOnly).toBe(true)
    // Design r1 #1: locked and empty, as drawn — no placeholder.
    expect(field.getAttribute('placeholder')).toBeNull()
    // Off even after the usual wait between sends.
    await waitOutCooldown()
    // The concept button is off with aria-disabled (it stays focusable) and ignores a press.
    const again = screen.getByRole('button', { name: 'Enviar otro código' })
    expect(again.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(again)
    await act(async () => {})
    expect(send).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('¿No te llegó el código?')).toBeNull()
  })

  it('Cambiar número still works', async () => {
    await typeWrongCode({ code: 'auth/too-many-requests' })
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar número' }))
    expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
  })

  it('nothing is saved', async () => {
    await typeWrongCode({ code: 'auth/too-many-requests' })
    await screen.findByText('Tu número no cambió y no perdiste nada. Vuelve a esta ventana en unos minutos.')
    expect(updateContact).not.toHaveBeenCalled()
    expect(markVerified).not.toHaveBeenCalled()
  })
})

describe('w-phone-taken', () => {
  it('names the other account by its masked email, with the three ways forward', async () => {
    const onUseOtherAccount = vi.fn()
    await typeWrongCode({ code: 'auth/credential-already-in-use', maskedEmail: 'c••••••@gmail.com' }, { onUseOtherAccount })
    expect(await screen.findByRole('heading', { name: 'Este celular ya está en otra cuenta' })).toBeTruthy()
    const line = screen.getByText(/es de la cuenta que entra con/)
    expect(line.textContent).toBe('El +51 900 000 101 es de la cuenta que entra con c••••••@gmail.com. Entra con esa cuenta, o usa otro número.')
    expect(screen.getByText('Paso 2 de 2')).toBeTruthy()
    // No code field, no Atrás: a result, not an input.
    expect(screen.queryByLabelText('Código de 6 dígitos')).toBeNull()
    expect(screen.queryByRole('button', { name: /atrás/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Entrar con esa cuenta' }))
    expect(onUseOtherAccount).toHaveBeenCalledTimes(1)
    expect(updateContact).not.toHaveBeenCalled()
  })

  it('Escríbenos opens Oqupa\'s WhatsApp in a new tab', async () => {
    await typeWrongCode({ code: 'auth/credential-already-in-use' })
    await screen.findByRole('heading', { name: 'Este celular ya está en otra cuenta' })
    expect(screen.getByText('¿No reconoces esa cuenta?')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Escríbenos' })
    expect(link.getAttribute('href')).toBe(SUPPORT_WHATSAPP_URL)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('hostile r1 #1: without a masked email there is no account to name, so no «Entrar con esa cuenta» — nobody is signed out into a dead end', async () => {
    const onUseOtherAccount = vi.fn()
    await typeWrongCode({ code: 'auth/account-exists-with-different-credential' }, { onUseOtherAccount })
    await screen.findByRole('heading', { name: 'Este celular ya está en otra cuenta' })
    expect(screen.getByText(/es de otra cuenta/).textContent).toBe('El +51 900 000 101 es de otra cuenta. Usa otro número.')
    expect(screen.queryByRole('button', { name: 'Entrar con esa cuenta' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Usar otro número' }).getAttribute('data-variant')).toBe('main')
    expect(screen.getByRole('link', { name: 'Escríbenos' })).toBeTruthy()
  })

  it('an address that is not masked is never shown', async () => {
    await typeWrongCode({ code: 'auth/credential-already-in-use', maskedEmail: 'carmen@gmail.com' })
    await screen.findByRole('heading', { name: 'Este celular ya está en otra cuenta' })
    expect(screen.queryByText(/carmen@gmail\.com/)).toBeNull()
  })

  it('Usar otro número: the number step, empty', async () => {
    await typeWrongCode({ code: 'auth/credential-already-in-use' })
    fireEvent.click(await screen.findByRole('button', { name: 'Usar otro número' }))
    expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('')
  })

  it('off, the old sentence stays', async () => {
    await typeWrongCode({ code: 'auth/credential-already-in-use', maskedEmail: 'c••••••@gmail.com' }, { states: false })
    expect(await screen.findByText('Este número ya está asociado a otra cuenta. Usa un número diferente.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Este celular ya está en otra cuenta' })).toBeNull()
  })
})
