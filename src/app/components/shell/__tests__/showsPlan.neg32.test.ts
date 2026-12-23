// NEG-32 (H2) — «Plan» stays in the side menu when the plan ended: it leads to «Renueva tu plan».
import { describe, it, expect } from 'vitest'
import { showsPlan } from '../showsPlan'

describe('showsPlan', () => {
  it('shows for a live plan, an ended plan and a Gratis administradora, while Negocio is on sale', () => {
    expect(showsPlan(true, true, 'negocio', false)).toBe(true)
    expect(showsPlan(true, true, 'paused', false)).toBe(true)
    expect(showsPlan(true, true, 'gratis', true)).toBe(true)
  })
  it('never when billing is off, when previewing another person, or when the plan is unknown', () => {
    expect(showsPlan(false, true, 'paused', false)).toBe(false)
    expect(showsPlan(true, false, 'negocio', false)).toBe(false)
    expect(showsPlan(true, true, null, false)).toBe(false)
    expect(showsPlan(true, true, 'gratis', false)).toBe(false)
  })
})
