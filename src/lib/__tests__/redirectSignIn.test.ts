// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { accountCreation } from '@/lib/accountCreation'
import { REDIRECT_NOTE_TTL_MS, clearRedirectMarker, holdForRedirectReturn, markRedirectStarted, redirectMarked } from '../redirectSignIn'

afterEach(() => {
  clearRedirectMarker()
  accountCreation.end()
})

// A new Google account coming back from its redirect has no profile until the
// terms are accepted. The profile guard signs such an account out unless an
// account creation is "in flight" — so the return must hold it, or a new
// person would be signed out before the terms sheet could open.
describe('holdForRedirectReturn', () => {
  it('holds the account creation on a page that finishes the sign-in', () => {
    markRedirectStarted()
    expect(holdForRedirectReturn('/entrar')).toBe(true)
    expect(accountCreation.isInFlight()).toBe(true)
  })
  it('holds it on the Tú page too (the card finishes it there)', () => {
    markRedirectStarted()
    expect(holdForRedirectReturn('/tu')).toBe(true)
  })
  it('does nothing without a sign-in on its way back', () => {
    expect(holdForRedirectReturn('/entrar')).toBe(false)
    expect(accountCreation.isInFlight()).toBe(false)
  })
  it('lets go on any other page: nobody there would ever finish it', () => {
    markRedirectStarted()
    expect(holdForRedirectReturn('/explorar')).toBe(false)
    expect(accountCreation.isInFlight()).toBe(false)
    expect(redirectMarked()).toBe(false)
  })
  it('forgets a sign-in abandoned at Google', () => {
    const then = Date.now() - REDIRECT_NOTE_TTL_MS - 1
    markRedirectStarted(then)
    expect(redirectMarked()).toBe(false)
    expect(holdForRedirectReturn('/entrar')).toBe(false)
  })
})
