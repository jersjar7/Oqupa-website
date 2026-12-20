// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/**
 * VAR-08 — contacting at phone width, behind `phoneContact`:
 *  - «Entra para contactar» is a bottom sheet (grab bar, no logo, drawn words);
 *  - «Tu celular» is a page with the phone keypad (Paso 1 de 2);
 *  - the code is ONE field, one-time-code, number keypad (Paso 2 de 2);
 *  - the contact sheet: person, house, WHATSAPP with the message ready.
 * Switch off, or a computer: exactly what DISC-21 built.
 */
const sw = vi.hoisted(() => ({ on: true, phone: true }))
const h = vi.hoisted(() => ({
  send: vi.fn(),
  auth: { firebaseUser: null as null | { uid: string; emailVerified: boolean }, user: null as unknown, isLoading: false, isInitialized: true, refreshUser: vi.fn() },
}))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => name === 'phoneContact' && sw.on,
}))
vi.mock('@/app/components/shell/phoneShell', async (orig) => ({
  ...(await orig<typeof import('@/app/components/shell/phoneShell')>()),
  usePhoneWidth: () => sw.phone,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({
  authService: {
    sendPhoneVerificationCode: h.send, verifyPhoneCode: vi.fn(), initializeRecaptcha: vi.fn(), cleanupRecaptcha: vi.fn(),
    updateUserContactInfo: vi.fn(), markPhoneVerified: vi.fn(), linkedPhone: () => null,
    signInWithGoogle: vi.fn(), signInWithApple: vi.fn(), finishNewSocialAccount: vi.fn(), abandonNewSocialAccount: vi.fn(),
  },
}))
vi.mock('@/services/phoneStepFailures', () => ({ reportPhoneStepFailure: vi.fn() }))
vi.mock('@/lib/accountCreation', () => ({ accountCreation: { begin: vi.fn(), end: vi.fn() } }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({ refreshStoredProfile: vi.fn(async () => {}) }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { phoneCodeSent: 'a', phoneVerified: 'b', signedIn: 'c', emailVerified: 'd' },
  logContactGateStep: vi.fn(), logContactMilestone: vi.fn(), pendingContactErrand: () => null,
}))
vi.mock('@/lib/firebase', () => ({ analytics: {}, auth: {}, db: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() } }))

import ContactPhoneWindow from '@/app/features/contact/ContactPhoneWindow'
import ContactWindow from '@/app/features/contact/ContactWindow'
import EntrarModal from '@/app/features/entrar/EntrarModal'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'

beforeEach(() => {
  vi.clearAllMocks()
  sw.on = true; sw.phone = true
  h.send.mockResolvedValue('ver-1')
  h.auth.firebaseUser = { uid: 'u1', emailVerified: true }
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
afterEach(() => { cleanup(); act(() => useEntrarStore.getState().closeEntrar()) })

const GATE = { title: 'Entra para contactar', body: 'Confirma tu celular para escribirle a Lucía.', returnTo: '/property/x#contactar' }
const drawnBody = 'Así Lucía sabe quién le escribe. Tu número nunca aparece en público.'

function openGate() {
  act(() => useEntrarStore.getState().openEntrar({ ...GATE, body: drawnBody }))
  return render(<MemoryRouter><EntrarModal /></MemoryRouter>)
}

describe('m-w-gate — Entra para contactar as a bottom sheet', () => {
  it('on a phone: grab bar, the title in the header, the drawn words, no logo, no terms line', () => {
    openGate()
    const dlg = document.querySelector('dialog[data-sheet="entrar"]') as HTMLElement
    expect(dlg.querySelector('[data-grabber]')).toBeTruthy()
    expect(within(dlg).getByRole('heading', { name: 'Entra para contactar' })).toBeTruthy()
    expect(within(dlg).getByText(drawnBody)).toBeTruthy()
    expect(dlg.querySelector('img[alt="Oqupa"]')).toBeNull()
    expect(within(dlg).queryByTestId('terms-line')).toBeNull()
    expect(within(dlg).getByRole('button', { name: /continuar con google/i }).className).not.toContain('uppercase')
    expect(within(dlg).getByRole('button', { name: /continuar con apple/i })).toBeTruthy()
    expect(within(dlg).getByRole('button', { name: /correo/ })).toBeTruthy()
  })

  it('switch off: the logo and the terms line stay, as DISC-21 built it', () => {
    sw.on = false
    openGate()
    const dlg = document.querySelector('dialog[data-sheet="entrar"]') as HTMLElement
    expect(dlg.querySelector('[data-grabber]')).toBeNull()
    expect(dlg.querySelector('img[alt="Oqupa"]')).toBeTruthy()
    expect(within(dlg).getByTestId('terms-line')).toBeTruthy()
  })

  it('a computer: unchanged even with the switch on', () => {
    sw.phone = false
    openGate()
    const dlg = document.querySelector('dialog[data-sheet="entrar"]') as HTMLElement
    expect(dlg.querySelector('img[alt="Oqupa"]')).toBeTruthy()
    expect(dlg.querySelector('[data-grabber]')).toBeNull()
  })

  it('the Entrar button of the header (no gate words) keeps its own look', () => {
    act(() => useEntrarStore.getState().openEntrar())
    render(<MemoryRouter><EntrarModal /></MemoryRouter>)
    const dlg = document.querySelector('dialog[data-sheet="entrar"]') as HTMLElement
    expect(dlg.querySelector('img[alt="Oqupa"]')).toBeTruthy()
    expect(within(dlg).getByTestId('terms-line')).toBeTruthy()
  })
})

describe('m-w-phone1 / m-w-phone2 — Tu celular and the code as pages', () => {
  function renderPhone() { return render(<ContactPhoneWindow open onClose={vi.fn()} onVerified={vi.fn()} />) }

  it('Tu celular is a full page: ×, Entrar, Paso 1 de 2, the +51 chip, a tel field, ENVIAR CÓDIGO', () => {
    renderPhone()
    const dlg = document.querySelector('dialog[data-window="contact-phone"]') as HTMLElement
    expect(dlg.getAttribute('data-page')).toBe('phone')
    expect(dlg.querySelector('[data-grabber]')).toBeNull()
    expect(within(dlg).getByText('Entrar')).toBeTruthy()
    expect(within(dlg).getByText('Paso 1 de 2')).toBeTruthy()
    expect(within(dlg).getByRole('button', { name: 'Cerrar' })).toBeTruthy()
    expect(within(dlg).getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
    expect(within(dlg).getByText('Te enviamos un código por SMS para confirmar que eres tú. Tu número nunca aparece en público.')).toBeTruthy()
    expect(within(dlg).getByTestId('phone-chip').textContent).toContain('+51')
    const field = within(dlg).getByRole('textbox') as HTMLInputElement
    expect(field.getAttribute('type')).toBe('tel')
    expect(field.getAttribute('inputmode')).toBe('numeric')
    expect(within(dlg).getByRole('button', { name: /enviar código/i })).toBeTruthy()
  })

  it('the code page: Atrás, Paso 2 de 2, ONE one-time-code field with the number keypad', async () => {
    renderPhone()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '900000101' } })
    fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
    await screen.findByRole('heading', { name: 'Escribe el código' })
    const dlg = document.querySelector('dialog[data-window="contact-phone"]') as HTMLElement
    expect(within(dlg).getByText('Paso 2 de 2')).toBeTruthy()
    expect(within(dlg).getAllByRole('button', { name: 'Atrás' })).toHaveLength(1)
    const fields = dlg.querySelectorAll('input')
    expect(fields).toHaveLength(1)
    const code = fields[0] as HTMLInputElement
    expect(code.getAttribute('autocomplete')).toBe('one-time-code')
    expect(code.getAttribute('inputmode')).toBe('numeric')
    expect(code.getAttribute('placeholder')).toBeNull() // drawn empty
    expect(within(dlg).getByText('+51 900 000 101')).toBeTruthy()
  })

  it('Atrás on the code page goes back to the number', async () => {
    renderPhone()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '900000101' } })
    fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
    await screen.findByRole('heading', { name: 'Escribe el código' })
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(screen.getByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
  })

  it('turning the phone sideways mid-flow keeps the page (the step and the reCAPTCHA stay put)', () => {
    const { rerender } = renderPhone()
    sw.phone = false
    rerender(<ContactPhoneWindow open onClose={vi.fn()} onVerified={vi.fn()} />)
    expect(document.querySelector('dialog[data-window="contact-phone"]')?.getAttribute('data-page')).toBe('phone')
  })

  it('← while the code is being checked does nothing', async () => {
    let release: () => void = () => {}
    const { authService } = await import('@/services/authService')
    ;(authService.verifyPhoneCode as ReturnType<typeof vi.fn>).mockImplementation(() => new Promise<void>((r) => { release = r }))
    renderPhone()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '900000101' } })
    fireEvent.click(screen.getByRole('button', { name: /enviar código/i }))
    await screen.findByRole('heading', { name: 'Escribe el código' })
    fireEvent.change(document.querySelector('dialog input') as HTMLInputElement, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(screen.getByRole('heading', { name: 'Escribe el código' })).toBeTruthy()
    release()
  })

  it('switch off: still the DISC-21 sheet over the listing', () => {
    sw.on = false
    renderPhone()
    const dlg = document.querySelector('dialog[data-window="contact-phone"]') as HTMLElement
    expect(dlg.getAttribute('data-page')).toBeNull()
    expect(within(dlg).getByLabelText('Tu celular')).toBeTruthy()
  })
})

describe('m-w-contact — the contact sheet', () => {
  const GREETING = 'Hola Lucía, vi tu propiedad en Oqupa: Casa en Los Ejidos por US$ 185,000. Me interesa.'
  const props = {
    open: true, onClose: vi.fn(), device: 'phone' as const, name: 'Lucía Paredes', line: 'Asesor',
    listingTitle: 'Casa en Los Ejidos', listingFacts: 'US$ 185,000 · 4 hab. · 240 m²', photoUrl: null,
    personPhotoUrl: 'https://x/p.webp', phone: '+51900000101', greeting: GREETING,
  }

  it('on a phone: grab bar, no ×, WHATSAPP opens the chat with the message ready, the drawn line', () => {
    render(<ContactWindow {...props} />)
    const dlg = document.querySelector('dialog[data-window="contact"]') as HTMLElement
    expect(dlg.querySelector('[data-grabber]')).toBeTruthy()
    // Not drawn, but still there for VoiceOver and the keyboard (hostile review #1).
    const close = within(dlg).getByRole('button', { name: 'Cerrar' })
    expect(close.className).toContain('sr-only')
    const wa = within(dlg).getByRole('link', { name: 'WhatsApp' })
    expect(wa.getAttribute('href')).toBe(`https://wa.me/51900000101?text=${encodeURIComponent(GREETING)}`)
    expect(within(dlg).getByRole('link', { name: 'Llamar' }).getAttribute('href')).toBe('tel:+51900000101')
    expect(within(dlg).getByRole('button', { name: 'Copiar número' })).toBeTruthy()
    expect(within(dlg).getByText('WhatsApp se abre con un mensaje listo: “Hola Lucía, vi tu propiedad en Oqupa…”')).toBeTruthy()
  })

  it('switch off: the DISC-21 sheet, with its ×', () => {
    sw.on = false
    render(<ContactWindow {...props} />)
    const dlg = document.querySelector('dialog[data-window="contact"]') as HTMLElement
    expect(dlg.querySelector('[data-grabber]')).toBeNull()
    expect(within(dlg).getByRole('button', { name: 'Cerrar' })).toBeTruthy()
    expect(within(dlg).getByText(/^Se abre WhatsApp con un mensaje listo/)).toBeTruthy()
  })
})
