import { describe, expect, it } from 'vitest'
import { stableKey } from '../idemKey'

const GATEWAY = /^[A-Za-z0-9-]{16,100}$/

describe('stableKey', () => {
  it('turns keys built from studio ids into ones the gateway accepts', () => {
    for (const raw of ['choose-vr_CLUhjkm2VmZ5ZpV6W-5JjrnL-continue', 'cancel-job_jZuR2TbMeaR6O6ImshHY', 'generate-jZuR2TbMeaR6O6ImshHY', 'x', 'a'.repeat(300)]) {
      expect(stableKey(raw)).toMatch(GATEWAY)
    }
  })
  it('is stable: the same request gives the same key', () => {
    expect(stableKey('cancel-job_abc_def_ghi_jkl')).toBe(stableKey('cancel-job_abc_def_ghi_jkl'))
  })
  it('keeps different requests different', () => {
    expect(stableKey('choose-vr_a1b2c3d4e5-continue')).not.toBe(stableKey('choose-vr_a1b2c3d4e5-improve_ai'))
  })
})
