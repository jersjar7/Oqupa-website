import { describe, it, expect } from 'vitest'
import { decisionHref } from '../opsWords'
import { mvcsMessage, numberKey, outcomeFor, parseRegistryNumber } from '../mvcs/mvcsWords'

// Fake numbers only (never a real registry number).
describe('PUB-31 — the comparison mirrors the server (lib/mvcs-review.js)', () => {
  it('reads a number as copied from the registry', () => {
    expect(parseRegistryNumber(' N.º 00042 ')).toBe('00042')
    expect(parseRegistryNumber('nro. pn 0042')).toBe('PN0042')
    expect(parseRegistryNumber('x')).toBeNull()
    expect(parseRegistryNumber('ABC')).toBeNull() // no digit
    expect(parseRegistryNumber('0'.repeat(41))).toBeNull()
    expect(parseRegistryNumber('000\t42')).toBeNull() // the server refuses a pasted tab too
  })

  it('compares groups without leading zeros, never across a hyphen', () => {
    expect(numberKey('00042')).toBe(numberKey('42'))
    expect(numberKey('PN-0042')).toBe(numberKey('PN-42'))
    expect(numberKey('1-234')).not.toBe(numberKey('12-34'))
    expect(numberKey('1--23')).not.toBe(numberKey('123'))
  })

  it('the outcome each decision reaches: a different number is always «no figura»', () => {
    expect(outcomeFor('confirm', '00042', '42')).toEqual({ outcome: 'confirmado', mismatch: false })
    expect(outcomeFor('confirm', '00042', '00043')).toEqual({ outcome: 'no_figura', mismatch: true })
    expect(outcomeFor('not_current', '00042', '00042')).toEqual({ outcome: 'no_vigente', mismatch: false })
    expect(outcomeFor('not_current', '00042', '00043')).toEqual({ outcome: 'no_figura', mismatch: true })
    expect(outcomeFor('not_found', '00042', null)).toEqual({ outcome: 'no_figura', mismatch: false })
    expect(outcomeFor('confirm', '00042', null)).toBeNull()
  })

  it('the emails say what the server sends (stories-ops-mail §5)', () => {
    const ok = mvcsMessage('confirmado', { typed: '00042', published: '00042', approved: true })
    expect(ok.subject).toBe('Confirmamos tu registro de asesor')
    expect(ok.body[0]).toBe('Tu perfil ya muestra «Registro\u00a0MVCS\u00a0N.º\u00a000042».')
    expect(ok.button).toBe('Ver mi perfil')
    const waiting = mvcsMessage('confirmado', { typed: '00042', published: '00042', approved: false })
    expect(waiting.body[0]).toMatch(/cuando aprobemos tu solicitud de asesor\.$/)
    expect(waiting.button).toBeUndefined()
    const nf = mvcsMessage('no_figura', { typed: '00042', published: '00042', approved: true })
    expect(nf.subject).toBe('No encontramos tu registro')
    expect(nf.button).toBe('Corregir el número')
    expect(nf.body).toContain('Mientras tanto, tu perfil no muestra ningún número de registro.')
    const nv = mvcsMessage('no_vigente', { typed: '00042', published: '00042', approved: true })
    expect(nv.subject).toBe('Tu registro no está vigente')
    expect(nv.button).toBeUndefined()
  })

  it('Hoy and the case page open an MVCS case on its own page', () => {
    expect(decisionHref({ kind: 'mvcs.check', caseId: 'mvcs.check_u1' })).toBe('/app/equipo-oqupa/registro-asesores/mvcs.check_u1')
  })
})
