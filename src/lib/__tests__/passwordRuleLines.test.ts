// ONB-02 / batch A: the four password lines the concept draws (w-newpass,
// w-x-password, w-signup) say the same rule as ADR-046 #7, in other words.
import { describe, it, expect } from 'vitest'
import { PASSWORD_RULE_LINES, passwordRuleLinesMet } from '../passwordRuleLines'
import { missingPasswordRules } from '../passwordRules'

describe('PASSWORD_RULE_LINES', () => {
  it('are the four drawn lines, in order', () => {
    expect(PASSWORD_RULE_LINES.map((l) => l.label)).toEqual([
      'Al menos 8 caracteres',
      'Una mayúscula y una minúscula',
      'Un número',
      'Un símbolo, como ! ? # o @',
    ])
  })

  it('tick one by one as she types', () => {
    const met = (pw: string) => PASSWORD_RULE_LINES.map((l) => l.met(pw))
    expect(met('')).toEqual([false, false, false, false])
    expect(met('abcdefgh')).toEqual([true, false, false, false])
    expect(met('Abcdefgh')).toEqual([true, true, false, false])
    expect(met('Abcdefg1')).toEqual([true, true, true, false])
    expect(met('Abcdef1!')).toEqual([true, true, true, true])
    expect(met('ÑANDÚ12!')).toEqual([true, false, true, true])
    expect(met('Ñandú12!')).toEqual([true, true, true, true])
  })

  it('are all met exactly when the rule is met', () => {
    for (const pw of ['', 'a', 'Abcdef1!', 'abcdef1!', 'ABCDEF1!', 'Abcdefg!', 'Abcdefg1', 'Ab1!', 'Ñandú123!', 'contraseña segura 1A?']) {
      expect(passwordRuleLinesMet(pw)).toBe(missingPasswordRules(pw).length === 0)
    }
  })
})
