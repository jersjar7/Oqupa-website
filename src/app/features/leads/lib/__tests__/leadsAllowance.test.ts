import { describe, it, expect } from 'vitest'
import {
  limaMonth, monthWord, nextMonthDay, counterText, atLimitSentence, offerLine, sinceText, ofrecieronText, allowanceOf,
} from '../leadsAllowance'

describe('leadsAllowance', () => {
  it('the month is Lima\'s, not the UTC one', () => {
    expect(limaMonth(new Date('2026-12-01T03:00:00Z'))).toBe('2026-11') // 22:00 on the 30th in Lima
    expect(limaMonth(new Date('2026-12-01T05:00:00Z'))).toBe('2026-12')
  })
  it('names the month and the day it comes back', () => {
    expect(monthWord('2026-12')).toBe('diciembre')
    expect(nextMonthDay('2026-12')).toBe('1 de enero')
    expect(nextMonthDay('2026-03')).toBe('1 de abril')
  })
  it('a team reads «3 de hasta 5»; an asesor on his own «0 de 1»', () => {
    const team = allowanceOf({ scope: 'team', name: 'Sol del Norte', used: 3, limit: 5, month: '2026-12' })
    const own = allowanceOf({ scope: 'asesor', name: 'Tú', used: 0, limit: 1, month: '2026-12' })
    expect(counterText(team)).toBe('3 de hasta 5')
    expect(counterText(own)).toBe('0 de 1')
    expect(team.who).toBe('Sol del Norte · diciembre')
    expect(own.who).toBe('Tú · diciembre')
    expect(team.percent).toBe(60)
    expect(team.atLimit).toBe(false)
  })
  it('an unknown count shows no number and never blocks', () => {
    const a = allowanceOf({ scope: 'team', name: 'Sol del Norte', used: null, limit: 5, month: '2026-12' })
    expect(counterText(a)).toBe('5 al mes')
    expect(a.atLimit).toBe(false)
    expect(a.percent).toBe(0)
  })
  it('at the limit a team is told to write to us; a free asesor is not', () => {
    const team = allowanceOf({ scope: 'team', name: 'Sol del Norte', used: 5, limit: 5, month: '2026-12' })
    const own = allowanceOf({ scope: 'asesor', name: 'Tú', used: 1, limit: 1, month: '2026-12' })
    expect(team.atLimit).toBe(true)
    expect(team.needMore).toBe(true)
    expect(atLimitSentence(team)).toBe('Tu equipo usó las 5 de este mes.')
    expect(own.needMore).toBe(false)
    expect(atLimitSentence(own)).toBe('Ya usaste tu oportunidad de este mes. Se renueva el 1 de enero.')
    expect(team.percent).toBe(100)
  })
  it('a team with extra places counts them', () => {
    const a = allowanceOf({ scope: 'team', name: 'X', used: 5, limit: 7, month: '2026-12' })
    expect(a.atLimit).toBe(false)
    expect(counterText(a)).toBe('5 de hasta 7')
  })
  it('the line under the button', () => {
    expect(offerLine(allowanceOf({ scope: 'asesor', name: 'Tú', used: 0, limit: 1, month: '2026-12' }))).toBe('Es tu oportunidad de diciembre. Si te elige, recibes su WhatsApp.')
    expect(offerLine(allowanceOf({ scope: 'team', name: 'X', used: 0, limit: 5, month: '2026-12' }))).toBe('Si te elige, recibes su WhatsApp.')
  })
  it('how long ago, in plain words', () => {
    const now = new Date('2026-12-22T12:00:00Z')
    expect(sinceText(new Date('2026-12-22T11:50:00Z'), now)).toBe('hace unos minutos')
    expect(sinceText(new Date('2026-12-22T07:00:00Z'), now)).toBe('hace 5 h')
    expect(sinceText(new Date('2026-12-21T07:00:00Z'), now)).toBe('ayer')
    expect(sinceText(new Date('2026-12-20T07:00:00Z'), now)).toBe('hace 2 días')
    expect(sinceText(undefined, now)).toBe('')
  })
  it('how many offered', () => {
    expect(ofrecieronText(0, 3)).toBe('Nadie ofreció todavía')
    expect(ofrecieronText(2, 3)).toBe('2 de 3 ofrecieron')
    expect(ofrecieronText(1, 1)).toBe('1 de 1 ofreció')
  })
})
