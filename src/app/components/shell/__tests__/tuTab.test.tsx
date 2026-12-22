// @vitest-environment jsdom
// VAR-04 — the Tú tab always opens /tu (L41/L42), signed in or not, when the
// phoneAccount switch is on; off, it keeps its old destinations.
import { describe, it, expect } from 'vitest'
import { publicTabs } from '../BottomTabs'

describe('the Tú tab', () => {
  it('opens /tu signed out and signed in with the menu on', () => {
    expect(publicTabs(false, false, true).find((t) => t.id === 'tu')!.to).toBe('/tu')
    expect(publicTabs(true, false, true).find((t) => t.id === 'tu')!.to).toBe('/tu')
  })
  it('is lit on /tu only', () => {
    const tu = publicTabs(false, false, true).find((t) => t.id === 'tu')!
    expect(tu.match('/tu')).toBe(true)
    expect(tu.match('/entrar')).toBe(false)
    expect(tu.match('/cuenta-eliminada')).toBe(false)
  })
  it('keeps its old destinations with the menu off', () => {
    expect(publicTabs(false).find((t) => t.id === 'tu')!.to).toBe('/app/login')
    expect(publicTabs(true).find((t) => t.id === 'tu')!.to).toBe('/app')
  })
})
