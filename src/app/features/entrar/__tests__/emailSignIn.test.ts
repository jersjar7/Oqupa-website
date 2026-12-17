// ONB-02: Olvidé mi contraseña gives the same reply for any address (ADR-026).
import { describe, it, expect } from 'vitest'
import { forgotOutcome, EMAIL_SIGNIN_SWITCH, looksLikeEmail } from '../emailSignIn'

describe('forgotOutcome', () => {
  it('reads as sent whether or not the address has an account', () => {
    expect(forgotOutcome(undefined)).toBe('sent')
    expect(forgotOutcome('auth/user-not-found')).toBe('sent')
    expect(forgotOutcome('auth/email-not-found')).toBe('sent')
    expect(forgotOutcome('auth/invalid-credential')).toBe('sent')
    expect(forgotOutcome('auth/user-disabled')).toBe('sent')
  })
  it('says too many tries and a lost connection, which say nothing about the address', () => {
    expect(forgotOutcome('auth/too-many-requests')).toBe('too-many')
    expect(forgotOutcome('auth/network-request-failed')).toBe('network')
    expect(forgotOutcome('auth/invalid-email')).toBe('invalid-email')
  })
  it('anything else is a plain failure, never "no account"', () => {
    expect(forgotOutcome('auth/internal-error')).toBe('error')
    expect(forgotOutcome('functions/internal')).toBe('error')
  })
})

describe('looksLikeEmail', () => {
  it('needs something@something.something', () => {
    expect(looksLikeEmail(' carmen.silva@example.com ')).toBe(true)
    expect(looksLikeEmail('carmen@')).toBe(false)
    expect(looksLikeEmail('')).toBe(false)
  })
})

it('has its own switch, off until written true', () => {
  expect(EMAIL_SIGNIN_SWITCH).toBe('webEmailSignIn')
})
