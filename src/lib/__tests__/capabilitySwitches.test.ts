import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * F-07 on the website: `config/capabilities.switches` is read the way the
 * server reads it (functions/lib/capabilities.js). A switch is ON only when
 * it is literally `true`; anything else, and any failed read, is OFF.
 */

const getDoc = vi.fn()
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  getDoc: (ref: unknown) => getDoc(ref),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import { isSwitchOn, parseSwitches, readCapabilitySwitches, __resetCapabilitySwitchesForTests } from '../capabilitySwitches'

beforeEach(() => {
  getDoc.mockReset()
  __resetCapabilitySwitchesForTests()
})

describe('parseSwitches / isSwitchOn', () => {
  it('only a real boolean counts, and only true is on', () => {
    const s = parseSwitches({ switches: { shareKit: true, a: 'true', b: 1, c: false } })
    expect(isSwitchOn(s, 'shareKit')).toBe(true)
    expect(isSwitchOn(s, 'a')).toBe(false)
    expect(isSwitchOn(s, 'b')).toBe(false)
    expect(isSwitchOn(s, 'c')).toBe(false)
    expect(isSwitchOn(s, 'missing')).toBe(false)
  })

  it('a missing or odd document is all off', () => {
    expect(parseSwitches(undefined)).toEqual({})
    expect(parseSwitches({})).toEqual({})
    expect(parseSwitches({ switches: [true] })).toEqual({})
    expect(parseSwitches({ switches: 'on' })).toEqual({})
  })
})

describe('readCapabilitySwitches', () => {
  it('reads config/capabilities', async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ switches: { shareKit: true } }) })
    const s = await readCapabilitySwitches()
    expect(getDoc).toHaveBeenCalledWith({ path: 'config/capabilities' })
    expect(isSwitchOn(s, 'shareKit')).toBe(true)
  })

  it('a document that does not exist is all off', async () => {
    getDoc.mockResolvedValue({ exists: () => false, data: () => undefined })
    expect(await readCapabilitySwitches()).toEqual({})
  })

  it('a failed read is all off, and is not remembered', async () => {
    getDoc.mockRejectedValueOnce(new Error('offline'))
    expect(await readCapabilitySwitches()).toEqual({})
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ switches: { shareKit: true } }) })
    expect(isSwitchOn(await readCapabilitySwitches(), 'shareKit')).toBe(true)
  })

  it('a good read is remembered for a minute', async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ switches: { shareKit: true } }) })
    await readCapabilitySwitches()
    await readCapabilitySwitches()
    expect(getDoc).toHaveBeenCalledTimes(1)
  })
})
