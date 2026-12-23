// PUB-30: the identity review's words — each decision's email (the server's
// emailSpec, word for word), what a closed case says, the auto-delete line.
import { describe, it, expect } from 'vitest'
import { autoDeleteLine, CHOICES, identityCaseHref, identityMessage, identityOutcomeLine, outcomeWord, purposeLine } from '../identity/identityWords'
import { decisionHref } from '../opsWords'

describe('identity words', () => {
  it('a case opens on its own page, from Hoy and the case page', () => {
    expect(identityCaseHref('identity.review_c1')).toBe('/app/equipo-oqupa/identidad/identity.review_c1')
    expect(decisionHref({ kind: 'identity.review', caseId: 'identity.review_c1' })).toBe('/app/equipo-oqupa/identidad/identity.review_c1')
  })

  it('three decisions, in the drawing\'s words', () => {
    expect(CHOICES.map((c) => c.title)).toEqual(['Sí, es la misma persona', 'No se ve bien', 'No es la misma persona'])
    expect(CHOICES.map((c) => c.value)).toEqual(['same', 'unclear', 'different'])
  })

  it('the emails are the server\'s, word for word', () => {
    expect(identityMessage('same', {})).toEqual({
      subject: 'Revisamos tu verificación',
      body: ['Confirmamos que eres tú', 'Una persona de nuestro equipo revisó tu verificación, como pediste. Tu identidad quedó confirmada.', 'Tus fotos: Ya las borramos.'],
    })
    const retry = identityMessage('unclear', {})
    expect(retry.subject).toBe('No pudimos confirmar tu identidad')
    expect(retry.body.join(' ')).toContain('La foto del DNI no se lee bien')
    expect(retry.button).toBe('Intentar de nuevo')
    expect(retry.body).toContain('Todo lo demás en Oqupa sigue funcionando.')
    expect(identityMessage('different', {}).body).toContain('Todo lo demás en Oqupa sigue funcionando.')
    expect(identityMessage('different', {}).body.join(' ')).toContain('La selfie no coincide con la foto del DNI')
    expect(identityMessage('different', {}).button).toBeUndefined()
  })

  it('an inmobiliaria\'s approval also says the RUC review follows', () => {
    expect(identityMessage('same', { purpose: 'inmobiliaria_creator', subjectLabel: 'Casas Piura' }).body)
      .toContain('Ahora revisamos el RUC de Casas Piura. Te escribimos en un día hábil.')
    expect(identityMessage('same', { purpose: 'owner_house', subjectLabel: 'Casas Piura' }).body.join(' ')).not.toContain('RUC')
  })

  it('what each closed case says', () => {
    expect(outcomeWord('approved')).toBe('Es la misma persona')
    expect(outcomeWord('retry')).toBe('No se ve bien')
    expect(outcomeWord('declined')).toBe('No es la misma persona')
    expect(outcomeWord('vencido')).toBe('Nadie la revisó a tiempo')
    expect(outcomeWord('void')).toBe('Cerrado sin decidir')
    expect(outcomeWord(null)).toBe('Decidido')
  })

  it('the purpose line says what is being verified, never a name', () => {
    expect(purposeLine('inmobiliaria_creator', 'Casas Piura')).toBe('Crea la inmobiliaria Casas Piura')
    expect(purposeLine('inmobiliaria_creator', null)).toBe('Crea una inmobiliaria')
    expect(purposeLine('owner_takedown', null)).toBe('Dueño que retira una publicación')
    expect(purposeLine('owner_house', null)).toBe('Dueño de una casa')
    expect(purposeLine(null, null)).toBe('Verificación de identidad')
  })

  it('the auto-delete line, in Lima time', () => {
    // Fri 18 Dec 2026 7:40 Lima = 12:40 UTC
    expect(autoDeleteLine(Date.UTC(2026, 11, 18, 12, 40))).toBe('vie 18 dic a las 7:40')
  })

  it('what the screen says after a decision', () => {
    expect(identityOutcomeLine({ status: 'decided', caseId: 'x' }).message).toMatch(/^Fotos borradas en Didit\.$/)
    expect(identityOutcomeLine({ status: 'deleting', caseId: 'x' })).toEqual({
      kind: 'error', message: 'Guardamos tu decisión, pero Didit aún no confirmó el borrado. Lo reintentamos solos; el caso sigue abierto.',
    })
    expect(identityOutcomeLine({ status: 'stale', caseId: 'x' }).kind).toBe('error')
    expect(identityOutcomeLine({ status: 'superseded', caseId: 'x' }).message).toMatch(/ya terminó/)
    expect(identityOutcomeLine({ status: 'already-decided', caseId: 'x' }).message).toMatch(/Otra persona/)
  })
})
