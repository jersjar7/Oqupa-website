// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'

// DISC-21 (board w-phone1 / w-phone2): «Tu celular» and the code in one
// field, over the listing. The same Firebase calls as the account pipeline:
// the phone is LINKED to the account (never a new sign-in), the profile is
// refreshed, and only then is the contact asked for again.

const linked = vi.hoisted(() => ({ phone: null as string | null }))
const markVerified = vi.hoisted(() => vi.fn())
const { send, verify, initRecaptcha, cleanupRecaptcha, updateContact, refreshUser, milestone } = vi.hoisted(() => ({
  send: vi.fn(),
  verify: vi.fn(),
  initRecaptcha: vi.fn(),
  cleanupRecaptcha: vi.fn(),
  updateContact: vi.fn(),
  refreshUser: vi.fn(),
  milestone: vi.fn(),
}))

vi.mock('@/services/authService', () => ({
  authService: {
    sendPhoneVerificationCode: send,
    verifyPhoneCode: verify,
    initializeRecaptcha: initRecaptcha,
    cleanupRecaptcha,
    updateUserContactInfo: updateContact,
    markPhoneVerified: markVerified,
    linkedPhone: () => linked.phone,
  },
}))
const who = vi.hoisted(() => ({ user: null as null | { contactInfo?: Record<string, string> } }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({ firebaseUser: { uid: 'u1' }, user: who.user, refreshUser }),
}))
vi.mock('@/services/phoneStepFailures', () => ({ reportPhoneStepFailure: vi.fn() }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { phoneCodeSent: 'phone_code_sent', phoneVerified: 'phone_verified' },
  logContactGateStep: milestone,
}))
vi.mock('@/lib/firebase', () => ({ analytics: {}, auth: {}, db: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import ContactPhoneWindow from '../ContactPhoneWindow'

beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  send.mockResolvedValue('ver-1')
  verify.mockResolvedValue(undefined)
  updateContact.mockResolvedValue(undefined)
  refreshUser.mockResolvedValue(undefined)
})
afterEach(() => { cleanup(); who.user = null; linked.phone = null })

async function toCodeStep(onVerified = vi.fn()) {
  render(<ContactPhoneWindow open onClose={vi.fn()} onVerified={onVerified} />)
  expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
  expect(screen.getByText(/Tu número nunca aparece en público\./)).toBeTruthy()
  expect(screen.getByText('Paso 1 de 2')).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '912345678' } })
  fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
  await screen.findByRole('heading', { name: 'Escribe el código' })
  return onVerified
}

describe('Tu celular', () => {
  it('sends the code to +51 and the number typed, with the reCAPTCHA ready', async () => {
    await toCodeStep()
    expect(initRecaptcha).toHaveBeenCalled()
    expect(send).toHaveBeenCalledWith('+51912345678')
    expect(screen.getByText('Paso 2 de 2')).toBeTruthy()
    expect(screen.getByText('+51 912 345 678')).toBeTruthy()
  })

  it('a short number is not sent', () => {
    render(<ContactPhoneWindow open onClose={vi.fn()} onVerified={vi.fn()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '91234' } })
    fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
    expect(send).not.toHaveBeenCalled()
  })

  it('a refused send says why in Spanish and stays on the step', async () => {
    send.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/invalid-phone-number' }))
    render(<ContactPhoneWindow open onClose={vi.fn()} onVerified={vi.fn()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '912345678' } })
    fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/número/i))
    expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
  })
})

describe('the code, one field, checks itself', () => {
  it('the sixth digit links the phone, saves it as the WhatsApp number, refreshes, then onVerified', async () => {
    const onVerified = await toCodeStep()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '482913' } })
      await waitFor(() => expect(verify).toHaveBeenCalledWith('ver-1', '482913'))
      await waitFor(() => expect(updateContact).toHaveBeenCalledWith('u1', expect.objectContaining({ whatsappPhoneNumber: '+51912345678', countryCode: 'peru' })))
      await waitFor(() => expect(refreshUser).toHaveBeenCalled())
      await act(async () => { vi.advanceTimersByTime(500) })
      await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1))
    } finally {
      vi.useRealTimers()
    }
  })

  it('a wrong code says so and does not continue', async () => {
    const onVerified = await toCodeStep()
    verify.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/invalid-verification-code' }))
    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '111111' } })
    await screen.findByText('Ese código no es. Revísalo e inténtalo otra vez.')
    expect(onVerified).not.toHaveBeenCalled()
  })

  it('Atrás goes back to the number', async () => {
    await toCodeStep()
    fireEvent.click(screen.getByRole('button', { name: /atrás/i }))
    expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
  })
})

describe('hostile review round 1', () => {
  it('#2 a wait between SMS sends, kept when going back to the number', async () => {
    await toCodeStep()
    fireEvent.click(screen.getByRole('button', { name: /atrás/i }))
    const again = screen.getByRole('button', { name: /espera \d+ s/i })
    expect(again.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(again)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('#4 the pipeline\'s recovery hint is shown too', async () => {
    send.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/captcha-check-failed' }))
    render(<ContactPhoneWindow open onClose={vi.fn()} onVerified={vi.fn()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '912345678' } })
    fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/extensiones de privacidad/))
  })
})

describe('hostile review round 2', () => {
  it('#5 the number linked but the profile not saved: Reintentar finishes without a code', async () => {
    const onVerified = await toCodeStep()
    updateContact.mockRejectedValueOnce(new Error('offline'))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '482913' } })
      expect(await screen.findByText('Tu celular quedó confirmado, pero no pudimos guardarlo.')).toBeTruthy()
      expect(onVerified).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
      await waitFor(() => expect(updateContact).toHaveBeenCalledTimes(2))
      expect(verify).toHaveBeenCalledTimes(1)
      await act(async () => { vi.advanceTimersByTime(500) })
      await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1))
    } finally {
      vi.useRealTimers()
    }
  })

  it('#5 an existing seller keeps the contact time and note', async () => {
    who.user = { contactInfo: { whatsappPhoneNumber: '+51900000000', countryCode: 'peru', preferredContactTimeSlot: 'evening', additionalContactNotes: 'Solo tardes' } }
    await toCodeStep()
    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '482913' } })
    await waitFor(() => expect(updateContact).toHaveBeenCalledWith('u1', {
      whatsappPhoneNumber: '+51912345678', countryCode: 'peru', preferredContactTimeSlot: 'evening', additionalContactNotes: 'Solo tardes',
    }))
  })
})

describe('hostile review round 3', () => {
  it('#2 linked, but the profile mark failed: Reintentar marks and saves without a code', async () => {
    const onVerified = await toCodeStep()
    verify.mockImplementationOnce(async () => { linked.phone = '+51912345678'; throw Object.assign(new Error('x'), { code: 'unavailable' }) })
    markVerified.mockResolvedValue(undefined)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '482913' } })
      fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
      await waitFor(() => expect(markVerified).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(updateContact).toHaveBeenCalledWith('u1', expect.objectContaining({ whatsappPhoneNumber: '+51912345678' })))
      expect(verify).toHaveBeenCalledTimes(1)
      await act(async () => { vi.advanceTimersByTime(500) })
      await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1))
    } finally {
      vi.useRealTimers()
    }
  })

  it('#1 a pending save does not carry over to another number: the new code is checked', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
    await toCodeStep()
    linked.phone = '+51912345678'
    updateContact.mockRejectedValueOnce(new Error('offline'))
    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '482913' } })
    await screen.findByRole('button', { name: 'Reintentar' })
    fireEvent.click(screen.getByRole('button', { name: /atrás/i }))
    await waitFor(() => expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy())
    // After the wait, another number and a wrong code.
      for (let i = 0; i < 31; i++) await act(async () => { vi.advanceTimersByTime(1000) })
      fireEvent.change(screen.getByRole('textbox'), { target: { value: '987654321' } })
      fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
      await screen.findByRole('heading', { name: 'Escribe el código' })
      verify.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/invalid-verification-code' }))
      updateContact.mockClear()
      fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '000000' } })
      await waitFor(() => expect(verify).toHaveBeenCalledTimes(2))
      expect(updateContact).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('design review', () => {
  it('#1 the code box spans the window (concept B9)', async () => {
    await toCodeStep()
    const box = screen.getByLabelText('Código de 6 dígitos').parentElement as HTMLElement
    expect(box.className).not.toMatch(/max-w-\[326px\]/)
  })
})
