// @vitest-environment jsdom
// ONB-03 — Crear cuenta inside the Entrar window, as concept batch A draws it:
// step 1 email and password with the live rules (w-signup), the neutral
// failure (w-signup-taken), step 2 the four name fields and the one terms
// checkbox (w-signup-name, w-signup-name-error), step 3 «Revisa tu correo»
// with resend, change address and Ahora no (w-verifyemail, -resent, -change).
// Email confirmation is never skipped: the panel moves on only when Firebase
// says the email is confirmed.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
  svc: {
    sendEmailVerificationToCurrentUser: vi.fn(),
    requestEmailChange: vi.fn(),
    refreshSession: vi.fn(),
    updateUserName: vi.fn(),
  },
  create: vi.fn(),
  toast: vi.fn(),
  auth: {
    firebaseUser: null as null | { uid: string; email: string; emailVerified: boolean },
    refreshFirebaseUser: vi.fn(),
  },
  remember: vi.fn(),
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({
  createEmailAccount: h.create,
  isProfileSaveFailure: (e: unknown) => Boolean(e && typeof e === 'object' && 'profileSaveFailed' in e),
}))
vi.mock('@/app/features/auth/components/ProfileSaveRetry', () => ({ default: () => <p>retry</p> }))
vi.mock('@/app/features/ajustes/accountToast', () => ({ accountToast: h.toast }))
vi.mock('@/lib/emailChange', async (orig) => ({
  ...(await orig<typeof import('@/lib/emailChange')>()),
  rememberPendingEmailChange: h.remember,
}))

const { default: SignUpPanel } = await import('../SignUpPanel')

const fail = (code: string) => Object.assign(new Error(code), { code })
const EMAIL = 'carmen.silva@example.com'
const GOOD_PW = 'Secreta1!'

function renderPanel(props: Partial<Parameters<typeof SignUpPanel>[0]> = {}) {
  const cb = {
    onSignIn: vi.fn(),
    onForgot: vi.fn(),
    onConfirmed: vi.fn(),
    onNotNow: vi.fn(),
    onStepChange: vi.fn(),
    onSessionEnded: vi.fn(),
  }
  const utils = render(
    <MemoryRouter>
      <SignUpPanel {...cb} {...props} />
    </MemoryRouter>,
  )
  return { ...utils, ...cb }
}
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

function step1(email = EMAIL, pw = GOOD_PW) {
  type('Correo', email)
  type('Contraseña', pw)
  click('Continuar')
}
function fillNames(n: { first?: string; others?: string; paternal?: string; maternal?: string } = {}) {
  type('Primer nombre', n.first ?? 'Carmen')
  type(/Otros nombres/, n.others ?? 'Rosa')
  type('Apellido paterno', n.paternal ?? 'Silva')
  type('Apellido materno', n.maternal ?? 'Paredes')
}
function accountCreated(emailVerified = false) {
  // Returns the new account's uid, as createEmailAccount does. Returning
  // nothing left the window to bind to whichever account its first check saw,
  // and on CI's slower machines that check could land after a test had already
  // switched to another tab's account (2026-12-19).
  h.create.mockImplementation(async () => {
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified }
    return 'u1'
  })
}

beforeEach(() => {
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.create.mockReset()
  h.toast.mockReset()
  h.remember.mockReset()
  h.auth.firebaseUser = null
  h.auth.refreshFirebaseUser.mockReset().mockImplementation(async () => h.auth.firebaseUser)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('step 1 · w-signup', () => {
  it('draws Crea tu cuenta: the line, Correo, Contraseña with its eye, the four rules, CONTINUAR and Entrar', () => {
    const { onStepChange } = renderPanel()
    expect(screen.getByRole('heading', { name: 'Crea tu cuenta' })).toBeTruthy()
    expect(screen.getByText('Con tu correo y una contraseña.')).toBeTruthy()
    expect(screen.getByLabelText('Correo')).toBeTruthy()
    expect((screen.getByLabelText('Contraseña') as HTMLInputElement).type).toBe('password')
    for (const rule of ['Al menos 8 caracteres', 'Una mayúscula y una minúscula', 'Un número', 'Un símbolo, como ! ? # o @']) {
      expect(screen.getByText(rule)).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeTruthy()
    expect(screen.getByText('¿Ya tienes cuenta?')).toBeTruthy()
    expect(onStepChange).toHaveBeenLastCalledWith('form')
  })

  it('the rules tick green as she types', () => {
    renderPanel()
    type('Contraseña', 'Secreta1')
    const met = (t: string) => screen.getByText(t).closest('li')!.hasAttribute('data-met')
    expect(met('Al menos 8 caracteres')).toBe(true)
    expect(met('Un número')).toBe(true)
    expect(met('Un símbolo, como ! ? # o @')).toBe(false)
  })

  it('starts with the address it was handed', () => {
    renderPanel({ initialEmail: EMAIL })
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe(EMAIL)
  })

  it('refuses a bad address or an unmet rule, and creates nothing', () => {
    renderPanel()
    step1('carmen@', 'Secreta1')
    expect(screen.getByText('Ingresa un correo válido.')).toBeTruthy()
    expect(screen.getByText('Tu contraseña necesita un símbolo.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '¿Cómo te llamas?' })).toBeNull()
    expect(h.create).not.toHaveBeenCalled()
  })

  it('CONTINUAR goes to step 2 without creating the account yet', () => {
    const { onStepChange } = renderPanel()
    step1()
    expect(screen.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeTruthy()
    expect(onStepChange).toHaveBeenLastCalledWith('name')
    expect(h.create).not.toHaveBeenCalled()
  })

  it('«¿Ya tienes cuenta? Entrar» goes to signing in with the address typed', () => {
    const { onSignIn } = renderPanel()
    type('Correo', ` ${EMAIL} `)
    click('Entrar')
    expect(onSignIn).toHaveBeenCalledWith(EMAIL)
  })
})

describe('step 2 · w-signup-name', () => {
  it('draws the four fields, the DNI line and the one terms checkbox, unticked', () => {
    renderPanel()
    step1()
    expect(screen.getByText('Escríbelo como en tu DNI.')).toBeTruthy()
    for (const l of ['Primer nombre', 'Apellido paterno', 'Apellido materno']) expect(screen.getByLabelText(l)).toBeTruthy()
    expect(screen.getByText('opcional', { exact: false })).toBeTruthy()
    expect((screen.getByLabelText(/Otros nombres/) as HTMLInputElement).placeholder).toBe('Si tienes más de uno')
    const box = screen.getByRole('checkbox')
    expect(box.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(/Acepto los/).textContent!.replace(/\u00A0/g, ' ')).toBe('Acepto los Términos y la Política de privacidad.')
    expect(screen.getByRole('button', { name: 'Crear mi cuenta' })).toBeTruthy()
    // No «No tengo apellido materno» (waits on Jerson, ACC-18 question 3).
    expect(screen.queryByText(/No tengo apellido/i)).toBeNull()
  })

  it('w-signup-name-error: the missing surname and the unticked box, each with its red line; nothing created', () => {
    renderPanel()
    step1()
    fillNames({ others: '', maternal: '' })
    click('Crear mi cuenta')
    expect(screen.getByText('Escribe tu apellido materno.')).toBeTruthy()
    expect(screen.getByText('Márcala para crear tu cuenta.')).toBeTruthy()
    expect(h.create).not.toHaveBeenCalled()
  })

  it('creates the account with the terms accepted — the name is not written before the email is confirmed (hostile r1 #1)', async () => {
    accountCreated()
    const { onStepChange } = renderPanel()
    step1(` ${EMAIL} `)
    fillNames()
    fireEvent.click(screen.getByRole('checkbox'))
    click('Crear mi cuenta')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    expect(h.create).toHaveBeenCalledWith(EMAIL, GOOD_PW, { termsAccepted: true })
    expect(h.svc.updateUserName).not.toHaveBeenCalled()
    // The step report is an effect: under a loaded run it lands after the heading.
    await waitFor(() => expect(onStepChange).toHaveBeenLastCalledWith('verify'))
  })

  it('Atrás from step 2 keeps what she typed in step 1', () => {
    const ref = { current: null as null | { back: () => void } }
    renderPanel({ ref: ref as never })
    step1()
    act(() => ref.current!.back())
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe(EMAIL)
    expect((screen.getByLabelText('Contraseña') as HTMLInputElement).value).toBe(GOOD_PW)
  })
})

describe('w-signup-taken — the neutral failure (ADR-026)', () => {
  async function failWith(code: string) {
    h.create.mockRejectedValue(fail(code))
    const utils = renderPanel()
    step1()
    fillNames()
    fireEvent.click(screen.getByRole('checkbox'))
    click('Crear mi cuenta')
    await screen.findByText('No pudimos crear tu cuenta con este correo.')
    return utils
  }

  it('a taken address: back on step 1 with the neutral words and both ways forward', async () => {
    const { onStepChange } = await failWith('auth/email-already-in-use')
    expect(screen.getByRole('heading', { name: 'Crea tu cuenta' })).toBeTruthy()
    expect(screen.getByText('Entrar con mi correo')).toBeTruthy()
    expect(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    expect(screen.getByText('¿Entraste con Google o Apple? Vuelve y usa ese botón.')).toBeTruthy()
    expect(screen.queryByLabelText('Contraseña')).toBeNull()
    // The step report is an effect: under a loaded run it lands after the words.
    await waitFor(() => expect(onStepChange).toHaveBeenLastCalledWith('form'))
  })

  it('a taken and a refused address read exactly the same', async () => {
    await failWith('auth/email-already-in-use')
    const taken = document.body.textContent
    cleanup()
    await failWith('auth/invalid-email')
    expect(document.body.textContent).toBe(taken)
  })

  it('«Entrar con mi correo» and «¿Olvidaste tu contraseña?» carry the address', async () => {
    const { onSignIn, onForgot } = await failWith('auth/email-already-in-use')
    fireEvent.click(screen.getByText('Entrar con mi correo'))
    expect(onSignIn).toHaveBeenCalledWith(EMAIL)
    click('¿Olvidaste tu contraseña?')
    expect(onForgot).toHaveBeenCalledWith(EMAIL)
  })

  it('changing the address brings the form back, password kept', async () => {
    await failWith('auth/email-already-in-use')
    type('Correo', 'otra@example.com')
    expect(screen.queryByText('No pudimos crear tu cuenta con este correo.')).toBeNull()
    expect((screen.getByLabelText('Contraseña') as HTMLInputElement).value).toBe(GOOD_PW)
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeTruthy()
  })

  it('an answer that says nothing about the address stays on step 2 with its words', async () => {
    h.create.mockRejectedValue(fail('auth/network-request-failed'))
    renderPanel()
    step1()
    fillNames()
    fireEvent.click(screen.getByRole('checkbox'))
    click('Crear mi cuenta')
    expect(await screen.findByText(/Error de conexión/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeTruthy()
  })
})

describe('step 3 · w-verifyemail', () => {
  async function toStep3() {
    accountCreated()
    const utils = renderPanel()
    step1()
    fillNames()
    fireEvent.click(screen.getByRole('checkbox'))
    click('Crear mi cuenta')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    return utils
  }

  it('draws the address, the lines, REENVIAR CORREO, Cámbialo and Ahora no', async () => {
    await toStep3()
    expect(screen.getByText(EMAIL)).toBeTruthy()
    expect(screen.getByText(/Ábrelo para confirmar que es tuyo\. Cuando lo confirmes, esta ventana sigue sola\./)).toBeTruthy()
    expect(screen.getByText('Si no lo ves, mira en Spam o Promociones.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reenviar correo' })).toBeTruthy()
    expect(screen.getByText('¿No es tu correo?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cámbialo' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ahora no' })).toBeTruthy()
  })

  it('w-verifyemail-resent: REENVIAR sends another link, the toast, then «Reenviar en 0:59» off', async () => {
    await toStep3()
    h.svc.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined)
    click('Reenviar correo')
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith('Te enviamos otro enlace.'))
    const wait = await screen.findByRole('button', { name: /Reenviar en 1:00|Reenviar en 0:59/ })
    expect(wait.getAttribute('aria-disabled')).toBe('true')
  })

  it('moves on by itself once the email is confirmed (and only then)', async () => {
    const { onConfirmed } = await toStep3()
    expect(onConfirmed).not.toHaveBeenCalled()
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: true }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith('u1'))
    expect(h.svc.refreshSession).toHaveBeenCalled()
  })

  it('writes the four parts as the name only once the email is confirmed, before moving on (hostile r1 #1)', async () => {
    const order: string[] = []
    h.svc.updateUserName.mockImplementation(async () => { order.push('name') })
    const { onConfirmed } = await toStep3()
    onConfirmed.mockImplementation(() => order.push('confirmed'))
    expect(h.svc.updateUserName).not.toHaveBeenCalled()
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: true }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith('u1'))
    expect(h.svc.updateUserName).toHaveBeenCalledWith('u1', 'Carmen Rosa Silva Paredes')
    expect(order).toEqual(['name', 'confirmed'])
  })

  it('another account signed in from another tab is not confirmed or renamed (hostile r2 #1)', async () => {
    const { onConfirmed } = await toStep3()
    h.auth.firebaseUser = { uid: 'x9', email: 'otra@example.com', emailVerified: true }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(h.auth.refreshFirebaseUser).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 30))
    expect(onConfirmed).not.toHaveBeenCalled()
    expect(h.svc.updateUserName).not.toHaveBeenCalled()
  })

  it('a name that fails to save does not hold her back', async () => {
    h.svc.updateUserName.mockRejectedValue(fail('unavailable'))
    const { onConfirmed } = await toStep3()
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: true }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith('u1'))
  })

  it('Ahora no keeps the account and hands back', async () => {
    const { onNotNow } = await toStep3()
    click('Ahora no')
    expect(onNotNow).toHaveBeenCalled()
  })

  it('a profile that could not be saved: the retry, no step 3', async () => {
    h.create.mockRejectedValue(Object.assign(new Error('x'), { profileSaveFailed: true }))
    renderPanel()
    step1()
    fillNames()
    fireEvent.click(screen.getByRole('checkbox'))
    click('Crear mi cuenta')
    expect(await screen.findByText('retry')).toBeTruthy()
  })

  it('opened at step 3 for an account that already exists', () => {
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: false }
    renderPanel({ startOn: 'verify' })
    expect(screen.getByRole('heading', { name: 'Revisa tu correo' })).toBeTruthy()
    expect(screen.getByText(EMAIL)).toBeTruthy()
  })
})

describe('w-verifyemail-change — «Cámbialo»', () => {
  async function toChange() {
    accountCreated()
    const utils = renderPanel()
    step1()
    fillNames()
    fireEvent.click(screen.getByRole('checkbox'))
    click('Crear mi cuenta')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    click('Cámbialo')
    return utils
  }

  it('draws Cambia tu correo, its line, Correo, CANCELAR and ENVIAR ENLACE', async () => {
    const { onStepChange } = await toChange()
    expect(screen.getByRole('heading', { name: 'Cambia tu correo' })).toBeTruthy()
    expect(screen.getByText('Te enviamos el enlace al correo nuevo. El anterior deja de servir.')).toBeTruthy()
    expect(screen.getByLabelText('Correo')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enviar enlace' })).toBeTruthy()
    await waitFor(() => expect(onStepChange).toHaveBeenLastCalledWith('change'))
    // The password she just chose proves it is her; no field is drawn.
    expect(screen.queryByLabelText(/Contraseña/)).toBeNull()
  })

  it('sends the link to the new address with the password she chose, then shows it on step 3', async () => {
    h.svc.requestEmailChange.mockResolvedValue(undefined)
    await toChange()
    type('Correo', 'carmen.silva@gmail.com')
    click('Enviar enlace')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    expect(h.svc.requestEmailChange).toHaveBeenCalledWith('carmen.silva@gmail.com', GOOD_PW)
    expect(h.remember).toHaveBeenCalledWith('carmen.silva@gmail.com')
    expect(screen.getByText('carmen.silva@gmail.com')).toBeTruthy()
  })

  it('an address that already has an account reads like a free one (ADR-026)', async () => {
    h.svc.requestEmailChange.mockRejectedValue(fail('auth/email-already-in-use'))
    await toChange()
    type('Correo', 'tomado@example.com')
    click('Enviar enlace')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    expect(screen.getByText('tomado@example.com')).toBeTruthy()
  })

  it('refuses an incomplete address and the same one', async () => {
    await toChange()
    type('Correo', 'carmen@')
    click('Enviar enlace')
    expect(screen.getByText('Ingresa un correo válido.')).toBeTruthy()
    type('Correo', EMAIL)
    click('Enviar enlace')
    expect(screen.getByText('Ese ya es el correo de tu cuenta.')).toBeTruthy()
    expect(h.svc.requestEmailChange).not.toHaveBeenCalled()
  })

  it('CANCELAR goes back to step 3 unchanged', async () => {
    await toChange()
    click('Cancelar')
    expect(screen.getByRole('heading', { name: 'Revisa tu correo' })).toBeTruthy()
    expect(screen.getByText(EMAIL)).toBeTruthy()
  })

  it('after a change, REENVIAR asks for the change link again (not the old address)', async () => {
    h.svc.requestEmailChange.mockResolvedValue(undefined)
    await toChange()
    type('Correo', 'carmen.silva@gmail.com')
    click('Enviar enlace')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    click('Reenviar correo')
    await waitFor(() => expect(h.svc.requestEmailChange).toHaveBeenCalledTimes(2))
    expect(h.svc.sendEmailVerificationToCurrentUser).not.toHaveBeenCalled()
  })

  it('while Cambia tu correo is open, the old address confirmed by its old link does not move on (hostile r2 #2)', async () => {
    const { onConfirmed } = await toChange()
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: true }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(h.auth.refreshFirebaseUser).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 30))
    expect(onConfirmed).not.toHaveBeenCalled()
  })

  it('with a change pending, the old address confirmed by its old link does not move on (hostile r1 #2)', async () => {
    h.svc.requestEmailChange.mockResolvedValue(undefined)
    const { onConfirmed } = await toChange()
    type('Correo', 'carmen.silva@gmail.com')
    click('Enviar enlace')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: true }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(h.auth.refreshFirebaseUser).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 30))
    expect(onConfirmed).not.toHaveBeenCalled()
    expect(h.svc.updateUserName).not.toHaveBeenCalled()
  })

  it('opening the change link ends the session: hands over the new address to sign in with', async () => {
    h.svc.requestEmailChange.mockResolvedValue(undefined)
    const { onSessionEnded, rerender } = await toChange()
    type('Correo', 'carmen.silva@gmail.com')
    click('Enviar enlace')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    h.auth.firebaseUser = null
    rerender(<MemoryRouter><SignUpPanel onSignIn={vi.fn()} onForgot={vi.fn()} onConfirmed={vi.fn()} onNotNow={vi.fn()} onSessionEnded={onSessionEnded} /></MemoryRouter>)
    await waitFor(() => expect(onSessionEnded).toHaveBeenCalledWith('carmen.silva@gmail.com'))
  })
})

describe('the resent toast inside the window (design review r1 #1)', () => {
  it('is drawn in the window\'s own layer, not under its backdrop', async () => {
    accountCreated()
    const dialog = document.createElement('dialog')
    dialog.setAttribute('open', '')
    document.body.appendChild(dialog)
    const cb = { onSignIn: vi.fn(), onForgot: vi.fn(), onConfirmed: vi.fn(), onNotNow: vi.fn() }
    render(<MemoryRouter><SignUpPanel {...cb} /></MemoryRouter>, { container: dialog })
    step1()
    fillNames()
    fireEvent.click(screen.getByRole('checkbox'))
    click('Crear mi cuenta')
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    h.svc.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined)
    click('Reenviar correo')
    const status = await screen.findByRole('status')
    expect(status.textContent).toBe('Te enviamos otro enlace.')
    expect(status.parentElement).toBe(dialog)
    expect(h.toast).not.toHaveBeenCalled()
    dialog.remove()
  })
})
