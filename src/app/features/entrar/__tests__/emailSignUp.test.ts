// ONB-03 — website create account (concept batch A, w-signup … w-emailok-expired).
// The pure rules: the neutral create failure (ADR-026), the four name fields
// as drawn, the resend countdown and where a confirmed new account lands.
import { describe, it, expect } from 'vitest'
import {
  SIGNUP_COPY as C,
  signUpOutcome,
  nameFieldErrors,
  fullNameFrom,
  formatCountdown,
  landingAfterSignUp,
  firstNameOf,
} from '../emailSignUp'

describe('signUpOutcome — the neutral failure (ADR-026)', () => {
  it('a taken address and a refused address read the same', () => {
    for (const code of ['auth/email-already-in-use', 'auth/invalid-email', 'auth/user-disabled', 'auth/credential-already-in-use', 'auth/email-already-exists']) {
      expect(signUpOutcome(code)).toBe('neutral')
    }
  })
  it('answers that say nothing about the address stay as they are', () => {
    expect(signUpOutcome('auth/too-many-requests')).toBe('too-many')
    expect(signUpOutcome('auth/network-request-failed')).toBe('network')
    expect(signUpOutcome('auth/weak-password')).toBe('weak')
    expect(signUpOutcome('auth/internal-error')).toBe('error')
    expect(signUpOutcome(undefined)).toBe('error')
  })
  it('the neutral words never say the address has an account', () => {
    expect(C.taken).toBe('No pudimos crear tu cuenta con este correo.')
    expect(C.taken).not.toMatch(/existe|ya tiene|registrad/i)
  })
})

describe('the four name fields (w-signup-name, w-signup-name-error)', () => {
  const full = { first: 'Carmen', others: 'Rosa', paternal: 'Silva', maternal: 'Paredes' }
  it('all four filled: no errors', () => {
    expect(nameFieldErrors(full)).toEqual({})
  })
  it('Otros nombres may be empty', () => {
    expect(nameFieldErrors({ ...full, others: '  ' })).toEqual({})
  })
  it('Primer nombre, Apellido paterno and Apellido materno are required, in the drawn words', () => {
    expect(nameFieldErrors({ first: '', others: '', paternal: ' ', maternal: '' })).toEqual({
      first: 'Escribe tu primer nombre.',
      paternal: 'Escribe tu apellido paterno.',
      maternal: 'Escribe tu apellido materno.',
    })
  })
  it('no digits, only letters and the usual marks, in every field', () => {
    expect(nameFieldErrors({ ...full, first: 'Carm3n' }).first).toBe('No puede llevar números.')
    expect(nameFieldErrors({ ...full, others: 'Rosa_' }).others).toBe("Usa solo letras, espacios, apóstrofo ('), guion (-) y punto (.).")
    expect(nameFieldErrors({ ...full, paternal: 'De la Cruz', maternal: "O'Higgins-Pérez" })).toEqual({})
  })
  it('a required field needs a letter, and none is too long', () => {
    expect(nameFieldErrors({ ...full, maternal: '-' }).maternal).toBe("Usa solo letras, espacios, apóstrofo ('), guion (-) y punto (.).")
    expect(nameFieldErrors({ ...full, first: 'a'.repeat(51) }).first).toBe('Es demasiado largo.')
    expect(nameFieldErrors({ ...full, others: 'a'.repeat(101) }).others).toBe('Es demasiado largo.')
  })
  it('the name saved is the four parts in order, as typed (capitalized on save)', () => {
    expect(fullNameFrom(full)).toBe('Carmen Rosa Silva Paredes')
    expect(fullNameFrom({ ...full, others: '' })).toBe('Carmen Silva Paredes')
    expect(fullNameFrom({ first: ' ana ', others: ' maría ', paternal: 'de la cruz', maternal: 'pérez' })).toBe('ana maría de la cruz pérez')
  })
})

describe('the resend countdown (w-verifyemail-resent)', () => {
  it('reads m:ss', () => {
    expect(formatCountdown(42)).toBe('0:42')
    expect(formatCountdown(60)).toBe('1:00')
    expect(formatCountdown(5)).toBe('0:05')
    expect(C.resendIn(42)).toBe('Reenviar en 0:42')
  })
})

describe('where a new account lands once its email is confirmed', () => {
  it('the phone is asked only at contact or publish (batch A): a plain sign-up stays on the page', () => {
    expect(landingAfterSignUp(null)).toBe('stay')
  })
  it('from the contact gate: back on the listing, which asks for the phone over it', () => {
    expect(landingAfterSignUp({ purpose: undefined })).toBe('stay')
    expect(landingAfterSignUp({ purpose: 'contact' })).toBe('stay')
  })
  it('from PUBLICAR: on to publishing', () => {
    expect(landingAfterSignUp({ purpose: 'publish' })).toBe('publish')
  })
})

describe('Correo confirmado greets by the first name', () => {
  it('first word of the saved name, or nothing', () => {
    expect(firstNameOf('Carmen Rosa Silva Paredes')).toBe('Carmen')
    expect(firstNameOf('  ')).toBe(null)
    expect(firstNameOf(undefined)).toBe(null)
    expect(C.okBody('Carmen')).toBe('Listo, Carmen. Ya puedes guardar casas y seguir inmobiliarias.')
    expect(C.okBody(null)).toBe('Listo. Ya puedes guardar casas y seguir inmobiliarias.')
  })
})
