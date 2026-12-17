// ALN-05 — the built website screens aligned with the batch 2–3 drawings ride
// one server switch, off by default: with it off, nothing changes.
import { describe, expect, it } from 'vitest'
import { CONCEPT_ALIGN_SWITCH } from '../conceptAlign'
import { isSwitchOn } from '../capabilitySwitches'

describe('the ALN-05 switch', () => {
  it('is named webConceptAlign and is off unless literally true', () => {
    expect(CONCEPT_ALIGN_SWITCH).toBe('webConceptAlign')
    expect(isSwitchOn({}, CONCEPT_ALIGN_SWITCH)).toBe(false)
    expect(isSwitchOn({ webConceptAlign: false }, CONCEPT_ALIGN_SWITCH)).toBe(false)
    expect(isSwitchOn({ webConceptAlign: true }, CONCEPT_ALIGN_SWITCH)).toBe(true)
  })
})
