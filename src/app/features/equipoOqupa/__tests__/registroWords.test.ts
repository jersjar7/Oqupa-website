// PUB-32: the Registro's words (concept M19) — each coded entry said in Spanish, never raw.
import { describe, it, expect } from 'vitest'
import { aboutWord, decisionWord, periodOf, whenWord } from '../registro/registroWords'

const e = (kind: string, decision: string, details: Record<string, unknown> = {}) => ({ kind, decision, details })

describe('registroWords', () => {
  it('RUC decisions', () => {
    expect(decisionWord(e('ruc.check', 'approved', { basis: 'consulta_ruc' }))).toBe('Aprobó el RUC')
    expect(decisionWord(e('ruc.check', 'approved', { basis: 'document' }))).toBe('Aprobó el RUC con un documento')
    expect(decisionWord(e('ruc.check', 'asked', { doc: 'vigencia_poder' }))).toBe('Pidió un documento: vigencia de poder')
    expect(decisionWord(e('ruc.check', 'rejected', { reason: 'not_representative' }))).toBe('Rechazó: no figura como representante legal')
    expect(decisionWord(e('ruc.check', 'reopened'))).toBe('Reabrió el caso')
  })

  it('MVCS and Libro decisions; a refund in dollars from cents', () => {
    expect(decisionWord(e('mvcs.check', 'confirmado'))).toBe('Confirmó el registro MVCS')
    expect(decisionWord(e('mvcs.check', 'no_vigente'))).toBe('Figura, pero no vigente')
    expect(decisionWord(e('libro.hoja', 'answered', { onTime: true }))).toBe('Envió la respuesta')
    expect(decisionWord(e('libro.hoja', 'answered', { onTime: false, handledAs: 'queja' }))).toBe('Respondió la queja · fuera de plazo')
    expect(decisionWord(e('libro.hoja', 'refunded', { amount: 499, currency: 'usd' }))).toBe('Reembolsó US$ 4.99')
    expect(decisionWord(e('libro.hoja', 'refundRequested', { amount: 1500, currency: 'PEN' }))).toBe('Pidió el reembolso de S/. 15.00')
  })

  it('an unknown code is never shown raw', () => {
    expect(decisionWord(e('report', 'some_new_code'))).toBe('Tomó una decisión')
    expect(decisionWord(e('ruc.check', '=HYPERLINK("x")'))).toBe('Tomó una decisión')
  })

  it('what it was about, and when (Lima)', () => {
    expect(aboutWord({ kind: 'libro.hoja', subject: { type: 'hoja', id: '000000004-2026' } })).toBe('Libro de Reclamaciones · Hoja 000000004-2026')
    expect(aboutWord({ kind: 'ruc.check', subject: { type: 'inmobiliaria', id: 'abc' } })).toBe('Verificar RUC · Inmobiliaria abc')
    expect(whenWord(Date.parse('2026-12-18T11:20:00-05:00'))).toBe('18 dic, 11:20')
    expect(whenWord(null)).toBe('—')
  })

  it('a period of n Lima days ends today', () => {
    const now = Date.parse('2026-12-15T01:00:00-05:00')
    expect(periodOf(14, now)).toEqual({ from: '2026-12-02', to: '2026-12-15' })
    expect(periodOf(365, now)).toEqual({ from: '2025-12-16', to: '2026-12-15' })
  })
})
