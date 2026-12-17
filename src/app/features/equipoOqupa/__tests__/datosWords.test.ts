import { describe, it, expect } from 'vitest'
import {
  dataTypeOf, daysLeftLine, decisionChoices, outcomeLine, REASON_WORDS, TYPE_WORDS, BUTTON_SEND, caseHref as datosHref,
} from '../datos/datosWords'
import { decisionHref } from '../opsWords'

describe('datosWords', () => {
  it('names the three kinds and their legal time', () => {
    expect(TYPE_WORDS.access.title).toBe('Ver una copia de sus datos')
    expect(TYPE_WORDS.access.days).toBe(20)
    expect(TYPE_WORDS.correction.days).toBe(10)
    expect(TYPE_WORDS.deletion.days).toBe(10)
  })

  it('reads the kind from the case id, never from anything else', () => {
    expect(dataTypeOf('data.access_u1')).toBe('access')
    expect(dataTypeOf('data.deletion_abc')).toBe('deletion')
    expect(dataTypeOf('report_L1')).toBeNull()
    expect(dataTypeOf('data.oppose_u1')).toBeNull()
  })

  it('says the business days left in plain words', () => {
    expect(daysLeftLine(20)).toBe('20 días hábiles')
    expect(daysLeftLine(1)).toBe('1 día hábil')
    expect(daysLeftLine(0)).toBe('Vence hoy')
    expect(daysLeftLine(-2)).toBe('Venció hace 2 días hábiles')
    expect(daysLeftLine(-1)).toBe('Venció hace 1 día hábil')
    expect(daysLeftLine(null)).toBe('')
  })

  it('offers only what the server accepts for each kind', () => {
    expect(decisionChoices('access').map((c) => c.value)).toEqual(['answered'])
    expect(decisionChoices('correction').map((c) => c.value)).toEqual(['corrected', 'declined'])
    expect(decisionChoices('deletion').map((c) => c.value)).toEqual(['deleted', 'declined'])
  })

  it('has words for every reason the server codes, and none for «oppose»', () => {
    expect(Object.keys(REASON_WORDS).sort()).toEqual(['already_correct', 'not_held', 'self_service', 'titular_first'])
    expect(Object.keys(TYPE_WORDS)).not.toContain('oppose')
  })

  it('labels the send button', () => {
    expect(BUTTON_SEND.answered).toBe('Enviar y cerrar')
    expect(BUTTON_SEND.corrected).toBe('Enviar y cerrar')
    expect(BUTTON_SEND.deleted).toBe('Eliminar la cuenta y cerrar')
    expect(BUTTON_SEND.declined).toBe('Enviar y cerrar')
  })

  it('words each outcome of a decision, including the two refusals of the delete path', () => {
    expect(outcomeLine({ status: 'answered', caseId: 'x', version: 3 }, 'Ana').kind).toBe('done')
    expect(outcomeLine({ status: 'titular', caseId: 'x', sentence: 'Administra una inmobiliaria.' }, 'Ana')).toEqual({ kind: 'error', message: 'Administra una inmobiliaria.' })
    expect(outcomeLine({ status: 'refused-by-path', caseId: 'x', sentence: 'Hay un traspaso.' }, 'Ana').message).toBe('Hay un traspaso.')
    expect(outcomeLine({ status: 'stale', caseId: 'x', version: 5 }, 'Ana').message).toMatch(/cambió/)
    expect(outcomeLine({ status: 'not-holder', caseId: 'x' }, 'Ana').message).toMatch(/ya no tienes/i)
    expect(outcomeLine({ status: 'closed', caseId: 'x' }, 'Ana').message).toMatch(/ya se cerró/i)
    expect(outcomeLine({ status: 'own-case', caseId: 'x' }, 'Ana').message).toMatch(/sobre ti/)
    expect(outcomeLine({ status: 'scheduled', caseId: 'x', deleteAt: null }, 'Ana').kind).toBe('error')
    expect(outcomeLine({ status: 'void', caseId: 'x', version: 2 }, 'Ana').message).toMatch(/ya no existe/)
  })

  it('Hoy and the case page open a data request on its own page', () => {
    expect(datosHref('data.access_u1')).toBe('/app/equipo-oqupa/datos/data.access_u1')
    expect(decisionHref({ kind: 'data.deletion', caseId: 'data.deletion_u1' })).toBe('/app/equipo-oqupa/datos/data.deletion_u1')
  })
})
