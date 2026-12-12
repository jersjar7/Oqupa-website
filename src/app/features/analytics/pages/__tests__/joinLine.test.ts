import { describe, expect, it } from 'vitest'
import { joinLine } from '../../words'

describe('joinLine (period line)', () => {
  it('joins the parts with a middle dot', () => {
    expect(joinLine(['Del 11 nov al 10 dic', '', 'actualizado el 11 dic'])).toBe('Del 11 nov al 10 dic · actualizado el 11 dic')
  })
  it('starts with a capital and no stray dot when only the update time is known', () => {
    expect(joinLine(['', '', 'actualizado el 11 dic', ''])).toBe('Actualizado el 11 dic')
  })
  it('is empty when there is nothing to say', () => {
    expect(joinLine(['', ''])).toBe('')
  })
})
