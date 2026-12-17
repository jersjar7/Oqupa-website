import { describe, it, expect } from 'vitest'
import { toasterMobileOffset } from '../SiteToaster'

/** GAP-01 (m-w-locdenied): on a phone, toasts sit above the tab bar — only with the switch on. */
describe('toasterMobileOffset', () => {
  it('on: above the phone tab bar (0 without one)', () => {
    expect(toasterMobileOffset(true)).toEqual({ bottom: 'calc(var(--phone-tabbar, 0px) + 16px)' })
  })
  it('off: sonner\'s own place, as before', () => {
    expect(toasterMobileOffset(false)).toBeUndefined()
  })
})
