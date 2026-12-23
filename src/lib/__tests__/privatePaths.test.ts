// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { isPrivatePath, redactPrivatePath, stripReportFragment, takeReportFragment } from '../privatePaths'

// NEG-05 — an owner report's address is its key (spec 04 §4.1): nothing that
// leaves the browser may carry it.

describe('isPrivatePath', () => {
  it.each([
    ['/informe/abcdefghijklmnopqrstuv', true],
    ['/informe/abcdefghijklmnopqrstuv/', true],
    ['/informe/x', true],
    ['/autorizacion/L1abc', true],
    ['/autorizacion', false],
    ['/informe', false],
    ['/informes', false],
    ['/property/abc', false],
    ['/', false],
  ])('%s → %s', (path, expected) => {
    expect(isPrivatePath(path)).toBe(expected)
  })
})

describe('redactPrivatePath', () => {
  it('drops the report id', () => {
    expect(redactPrivatePath('/informe/abcdefghijklmnopqrstuv')).toBe('/informe')
    expect(redactPrivatePath('/autorizacion/L1abc')).toBe('/autorizacion')
  })
  it('leaves every other path alone', () => {
    expect(redactPrivatePath('/property/abc')).toBe('/property/abc')
    expect(redactPrivatePath('/')).toBe('/')
  })
})

describe('stripReportFragment (start-up, before the page code loads)', () => {
  it('takes the # off a report address at once and keeps it for the page, once', () => {
    window.history.replaceState(null, '', '/informe/abcdefghijklmnopqrstuv#KEY_key-0123456789abcd')
    stripReportFragment()
    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe('/informe/abcdefghijklmnopqrstuv')
    expect(takeReportFragment()).toBe('#KEY_key-0123456789abcd')
    expect(takeReportFragment()).toBeNull()
  })

  it('leaves other pages\' anchors alone', () => {
    window.history.replaceState(null, '', '/#caracteristicas')
    stripReportFragment()
    expect(window.location.hash).toBe('#caracteristicas')
    expect(takeReportFragment()).toBeNull()
    window.history.replaceState(null, '', '/')
  })
})

describe('ACC-05: the invitation link is a key', () => {
  it('is private and redacted to /invitacion', () => {
    const t = 'A'.repeat(43)
    expect(isPrivatePath(`/invitacion/${t}`)).toBe(true)
    expect(redactPrivatePath(`/invitacion/${t}`)).toBe('/invitacion')
    expect(redactPrivatePath('/informe/abc')).toBe('/informe')
  })
})
