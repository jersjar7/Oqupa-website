import { describe, it, expect } from 'vitest'
import {
  CONTACT_STATES_COPY as C,
  CONTACT_STATES_SWITCH,
  codeTroubleFor,
  maskedEmailOf,
  opensVerifyGate,
  canShowVerifyGate,
  takenLine,
} from '../contactPathStates'
import { releaseCollidedPhone } from '@/lib/phoneRelease'

// ONB-04 — the contact path's states as concept batches A and E draw them:
// w-verifygate (C61), w-phone2-expired (B27), w-phone2-toomany (B28),
// w-phone-taken (C59). Behind `webContactStates`.

describe('the switch', () => {
  it('is its own, off until written true', () => {
    expect(CONTACT_STATES_SWITCH).toBe('webContactStates')
  })
})

describe('codeTroubleFor — which drawn state a failed code shows', () => {
  it('an expired code (or its session) is w-phone2-expired', () => {
    expect(codeTroubleFor('auth/code-expired')).toBe('expired')
    expect(codeTroubleFor('auth/session-expired')).toBe('expired')
  })
  it('too many tries is w-phone2-toomany', () => {
    expect(codeTroubleFor('auth/too-many-requests')).toBe('locked')
  })
  it('a number on another finished account is w-phone-taken, whatever the SDK calls it', () => {
    expect(codeTroubleFor('auth/credential-already-in-use')).toBe('taken')
    expect(codeTroubleFor('auth/account-exists-with-different-credential')).toBe('taken')
  })
  it('anything else keeps its own sentence', () => {
    expect(codeTroubleFor('auth/invalid-verification-code')).toBeNull()
    expect(codeTroubleFor('auth/network-request-failed')).toBeNull()
    expect(codeTroubleFor('oqupa/caller-has-phone')).toBeNull()
    expect(codeTroubleFor('')).toBeNull()
  })
})

describe('the drawn words', () => {
  it('B27 / B35: the expired code, the app\'s words', () => {
    expect(C.expired).toBe('Este código ya venció. Pide uno nuevo.')
    expect(C.sendAnother).toBe('Enviar otro código')
    expect(C.changeNumber).toBe('Cambiar número')
  })
  it('B28: too many tries says nothing was lost', () => {
    expect(C.tooMany).toBe('Demasiados intentos. Espera unos minutos antes de intentar de nuevo.')
    expect(C.tooManyNote).toBe('Tu número no cambió y no perdiste nada. Vuelve a esta ventana en unos minutos.')
  })
  it('C59: the number on another account', () => {
    expect(C.takenTitle).toBe('Este celular ya está en otra cuenta')
    expect(C.useThatAccount).toBe('Entrar con esa cuenta')
    expect(C.useAnotherNumber).toBe('Usar otro número')
    expect(C.notYours).toBe('¿No reconoces esa cuenta?')
    expect(C.writeUs).toBe('Escríbenos')
  })
  it('C61: the unconfirmed-email gate', () => {
    expect(C.gateTitle).toBe('Confirma tu correo')
    expect(C.gateLead).toBe('Para contactar y publicar, abre el enlace que te enviamos a')
  })
})

describe('takenLine', () => {
  it('names the account by its masked email, as drawn', () => {
    expect(takenLine('900 000 101', 'c••••••@gmail.com')).toEqual({
      before: 'El +51 900 000 101 es de la cuenta que entra con ',
      email: 'c••••••@gmail.com',
      after: '. Entra con esa cuenta, o usa otro número.',
    })
  })
  it('without one (a phone-only account, or the server has not said), the same line without the name', () => {
    expect(takenLine('900 000 101', null)).toEqual({
      before: 'El +51 900 000 101 es de otra cuenta',
      email: null,
      after: '. Usa otro número.',
    })
  })
})

describe('maskedEmailOf — only a masked address is ever shown', () => {
  it('reads the server\'s masked address off the error', () => {
    expect(maskedEmailOf({ code: 'auth/credential-already-in-use', maskedEmail: 'c••••••@gmail.com' })).toBe('c••••••@gmail.com')
  })
  it('never shows an address that is not masked, or anything that is not an address', () => {
    expect(maskedEmailOf({ code: 'x', maskedEmail: 'carmen@gmail.com' })).toBeNull()
    expect(maskedEmailOf({ code: 'x', maskedEmail: '••••' })).toBeNull()
    expect(maskedEmailOf({ code: 'x', maskedEmail: 'c•• @gmail.com' })).toBeNull()
    expect(maskedEmailOf({ code: 'x', maskedEmail: 42 })).toBeNull()
    expect(maskedEmailOf({ code: 'x', maskedEmail: `c${'•'.repeat(300)}@gmail.com` })).toBeNull()
    expect(maskedEmailOf({ code: 'x' })).toBeNull()
    expect(maskedEmailOf(null)).toBeNull()
  })
})

describe('canShowVerifyGate — only an email-and-password account can be helped by it (hostile r1 #3)', () => {
  it('an email account with an address', () => {
    expect(canShowVerifyGate({ email: 'a@b.pe', providerData: [{ providerId: 'password' }] })).toBe(true)
  })
  it('no address, or no password to change it with: the old gate to the steps', () => {
    expect(canShowVerifyGate({ email: null, providerData: [{ providerId: 'password' }] })).toBe(false)
    expect(canShowVerifyGate({ email: 'a@privaterelay.appleid.com', providerData: [{ providerId: 'apple.com' }] })).toBe(false)
    expect(canShowVerifyGate({ email: 'a@gmail.com', providerData: [{ providerId: 'google.com' }] })).toBe(false)
    expect(canShowVerifyGate(null)).toBe(false)
  })
})

describe('opensVerifyGate', () => {
  it('the server says the email is unconfirmed: the gate, whatever our record says', () => {
    expect(opensVerifyGate('needs-email-verification', true)).toBe(true)
    expect(opensVerifyGate('needs-email-verification', false)).toBe(true)
  })
  it('the server checks the phone first: a phone refusal to an unconfirmed email is the gate too', () => {
    expect(opensVerifyGate('needs-phone-verification', false)).toBe(true)
    expect(opensVerifyGate('needs-phone-reverification', false)).toBe(true)
  })
  it('a confirmed email with no phone is «Tu celular», not the gate', () => {
    expect(opensVerifyGate('needs-phone-verification', true)).toBe(false)
    expect(opensVerifyGate('needs-phone-reverification', true)).toBe(false)
  })
  it('a visitor signs in first; anything else is not the gate', () => {
    expect(opensVerifyGate('needs-login', false)).toBe(false)
    expect(opensVerifyGate('rate-limited', false)).toBe(false)
    expect(opensVerifyGate('unavailable', false)).toBe(false)
  })
})

describe('releaseCollidedPhone carries the server\'s masked address', () => {
  const collision = { code: 'auth/credential-already-in-use', customData: { temporaryProof: 'tp', phoneNumber: '+51900000101' } }
  const deps = (details: Record<string, unknown>) => ({
    callRelease: () => Promise.reject({ code: 'functions/failed-precondition', details }),
    refreshSession: () => Promise.resolve(),
  })
  it('when the server names it', async () => {
    await expect(
      releaseCollidedPhone(collision, deps({ reason: 'held-by-active-account', maskedEmail: 'c••••••@gmail.com' })),
    ).rejects.toEqual({ code: 'auth/credential-already-in-use', maskedEmail: 'c••••••@gmail.com' })
  })
  it('and nothing extra when it does not', async () => {
    await expect(
      releaseCollidedPhone(collision, deps({ reason: 'held-by-active-account' })),
    ).rejects.toEqual({ code: 'auth/credential-already-in-use' })
  })
})
