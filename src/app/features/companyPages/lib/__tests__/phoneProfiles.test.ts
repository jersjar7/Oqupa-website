// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

/** VAR-12 — phone profiles need the switch AND a phone-width screen. */
const sw = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'phoneProfiles' && sw.on }))

import { usePhoneProfiles, PHONE_PROFILES_SWITCH } from '../phoneProfiles'

const width = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone && q.includes('max-width'), media: q, addEventListener() {}, removeEventListener() {} })) as never
}

describe('usePhoneProfiles', () => {
  it('is named phoneProfiles', () => expect(PHONE_PROFILES_SWITCH).toBe('phoneProfiles'))
  it('off by default, even on a phone', () => {
    sw.on = false; width(true)
    expect(renderHook(() => usePhoneProfiles()).result.current).toBe(false)
  })
  it('on, but a computer: false', () => {
    sw.on = true; width(false)
    expect(renderHook(() => usePhoneProfiles()).result.current).toBe(false)
  })
  it('on and a phone: true', () => {
    sw.on = true; width(true)
    expect(renderHook(() => usePhoneProfiles()).result.current).toBe(true)
  })
})
