// PUB-29: the words of the RUC screens. The messages must be the server's
// emails word for word (oqupa/functions lib/ruc-review.js emailSpec, spec 18 §6).
import { describe, it, expect } from 'vitest'
import {
  approvedMessage, askedMessage, initialsOf, normalizeRepInitials, outcomeLine, padronCell, rejectedMessage, sizeLabel, sunatWord, whenLabel, within, LIMITS,
} from '../ruc/rucWords'
import { decisionHref, rowSubject } from '../opsWords'

const limaMs = (iso: string) => Date.parse(`${iso}-05:00`)
const NOW = limaMs('2026-12-15T10:40:00')

describe('what the person receives — the server\'s emails, word for word', () => {
  it('approve', () => {
    const m = approvedMessage('Norte Hogar')
    expect(m.subject).toBe('Norte Hogar está verificada')
    expect(m.body[0]).toBe('Revisamos el RUC de Norte Hogar en SUNAT y confirmamos que eres su representante legal. Tu inmobiliaria ya figura como verificada en Oqupa.')
  })

  it('ask: the vigencia de poder, or the document the reviewer names', () => {
    const v = askedMessage('Norte Hogar', 'vigencia_poder')
    expect(v.subject).toBe('Falta un documento para verificar Norte Hogar')
    expect(v.body[0]).toBe('Para confirmar que representas a Norte Hogar, necesitamos tu vigencia de poder de SUNARP. Súbela y la revisamos en un día hábil.')
    expect(v.body).toContain('Mientras tanto, tu inmobiliaria funciona igual, sin la insignia de verificada.')
    expect(v.button).toBe('Subir documento')
    expect(askedMessage('Norte Hogar', 'other', '  Copia   literal ').body[0])
      .toBe('Para confirmar que representas a Norte Hogar, necesitamos este documento: Copia literal. Súbelo y lo revisamos en un día hábil.')
  })

  it('reject: each reason\'s message', () => {
    expect(rejectedMessage('Casa Piura', 'not_representative').body[0]).toMatch(/^Revisamos el RUC de Casa Piura en SUNAT y no figuras entre sus representantes legales\. .*No la adjuntes a un correo\.$/)
    expect(rejectedMessage('Grupo Tallán', 'ruc_not_active').body[0]).toBe('En SUNAT, el RUC de Grupo Tallán no figura como activo y habido: o no está activo, o SUNAT no encuentra a la empresa en su domicilio fiscal. Cuando SUNAT lo actualice, escríbenos a equipo@oqupa.com y lo revisamos de nuevo.')
    const other = rejectedMessage('Casa Piura', 'other', 'La vigencia de poder que enviaste está vencida.')
    expect(other.body[0]).toBe('La vigencia de poder que enviaste está vencida.')
    expect(other.button).toBeUndefined()
    expect(rejectedMessage('X', 'ruc_not_active').body[1]).toBe('Mientras tanto, tu inmobiliaria funciona igual, sin la insignia de verificada.')
  })

  it('reject, not a representative, with the initials: the «Falta un paso» email', () => {
    const m = rejectedMessage('Sol del Norte', 'not_representative', '', 'R. Z.')
    expect(m.subject).toBe('Falta un paso para verificar Sol del Norte')
    expect(m.body[0]).toBe('Confirmamos que eres tú, pero no figuras como representante legal de Sol del Norte en SUNAT.')
    expect(m.body[1]).toBe('En SUNAT figura R. Z. Envíale el enlace y verifica Sol del Norte desde su celular.')
    expect(m.button).toBe('Enviarle el enlace')
    // No initials yet: the plain message.
    expect(rejectedMessage('Sol del Norte', 'not_representative', '', '').subject).toBe('No pudimos verificar Sol del Norte')
  })

  it('the initials: two to four single letters, never a name', () => {
    expect(normalizeRepInitials('r z')).toBe('R. Z.')
    expect(normalizeRepInitials('RZ')).toBe('R. Z.')
    expect(normalizeRepInitials('R.Z.')).toBe('R. Z.')
    expect(normalizeRepInitials('A. B. C. D.')).toBe('A. B. C. D.')
    for (const bad of ['Raúl Zapata', 'Raul', 'ANA', 'R', 'R. Z. A. B. C.', 'R1 Z', 'R-Z', '', '  ', 'R. Zapata']) expect(normalizeRepInitials(bad)).toBeNull()
  })

  it('never a RUC in any message', () => {
    const all = [approvedMessage('A'), askedMessage('A', 'vigencia_poder'), rejectedMessage('A', 'ruc_not_active'), rejectedMessage('A', 'not_representative')]
    expect(JSON.stringify(all)).not.toMatch(/\d{11}/)
  })
})

describe('the queue\'s pre-check', () => {
  it('ACTIVO and HABIDO read fine; no habido is bad (red); a padrón that never answered is unchecked', () => {
    expect(padronCell({ check: 'ok', estado: 'ACTIVO', condicion: 'HABIDO' })).toEqual({ text: 'Activo · Habido', tone: 'ok' })
    expect(padronCell({ check: 'not_ok', estado: 'ACTIVO', condicion: 'NO HABIDO' })).toEqual({ text: 'Activo · No habido', tone: 'bad' })
    expect(padronCell({ check: 'unchecked', estado: null, condicion: null }).tone).toBe('unchecked')
  })

  it('small words', () => {
    expect(sunatWord('BAJA DE OFICIO')).toBe('Baja de oficio')
    expect(initialsOf('Norte Hogar')).toBe('NH')
    expect(initialsOf('Grupo  Tallán S.A.C.')).toBe('GT')
    expect(sizeLabel(412 * 1024)).toBe('412 KB')
    expect(sizeLabel(2.5 * 1024 * 1024)).toBe('2,5 MB')
    expect(whenLabel(limaMs('2026-12-15T09:30:00'), NOW)).toBe('Hoy 9:30')
    expect(whenLabel(limaMs('2026-12-14T17:00:00'), NOW)).toBe('Ayer 17:00')
    expect(whenLabel(limaMs('2026-12-11T08:05:00'), NOW)).toBe('vie 11 dic 8:05')
  })

  it('the limits the server enforces, on the cleaned text', () => {
    expect(within('  ab  ', LIMITS.repName)).toBe(false)
    expect(within('Ana  Ruiz', LIMITS.repName)).toBe(true)
    expect(within('corta', LIMITS.reasonText)).toBe(false)
  })

  it('a RUC row links to its own page and is named by the company', () => {
    expect(decisionHref({ kind: 'ruc.check', caseId: 'ruc.check_i1', subject: { id: 'i1' } })).toBe('/app/equipo-oqupa/verificar-ruc/ruc.check_i1')
    expect(rowSubject({ subject: { type: 'inmobiliaria', id: 'i1' }, ruc: { name: 'Norte Hogar' } })).toBe('Norte Hogar')
    expect(rowSubject({ subject: { type: 'inmobiliaria', id: 'i1' } })).toBe('Inmobiliaria i1')
  })
})

describe('what the screen says after a decision', () => {
  it('done, with a note when no email could go', () => {
    expect(outcomeLine({ status: 'approved', caseId: 'c', version: 3, mailQueued: true }, 'Norte Hogar')).toEqual({ kind: 'done', message: 'Norte Hogar está verificada.' })
    expect(outcomeLine({ status: 'rejected', caseId: 'c', version: 3, mailQueued: false }, 'X').message).toMatch(/No le enviamos correo/)
    expect(outcomeLine({ status: 'asked', caseId: 'c', version: 3, mailQueued: true }, 'X').message).toMatch(/El plazo se detiene/)
  })
  it('refusals with nothing written', () => {
    expect(outcomeLine({ status: 'stale', caseId: 'c' }, 'X').kind).toBe('error')
    expect(outcomeLine({ status: 'not-holder', caseId: 'c' }, 'X').message).toBe('Ya no tienes este caso. Tómalo para decidir.')
  })
})
