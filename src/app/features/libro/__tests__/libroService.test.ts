// DISC-10 — the callable's answers become values the page shows in Spanish.
import { describe, it, expect } from 'vitest'
import { readAnswer } from '../libroService'

describe('readAnswer', () => {
  it('a filed Hoja gives its receipt', () => {
    expect(readAnswer({ status: 'filed', number: '000000018-2026', filedDate: '2026-12-14', filedAt: '2026-12-14T10:00:00-05:00', dueDate: '2027-01-07' }))
      .toEqual({ status: 'filed', number: '000000018-2026', filedDate: '2026-12-14', filedAt: '2026-12-14T10:00:00-05:00', dueDate: '2027-01-07' })
  })
  it('a refusal keeps the server\'s Spanish message and field', () => {
    expect(readAnswer({ status: 'refused', refusal: { code: 'invalid', field: 'consumer.email', message: 'Revisa tu correo electrónico.' } }))
      .toEqual({ status: 'refused', code: 'invalid', field: 'consumer.email', message: 'Revisa tu correo electrónico.' })
  })
  it('anything else is our own Spanish line, never raw text', () => {
    expect(readAnswer(null)).toEqual({ status: 'refused', code: 'internal', message: 'No pudimos registrar tu reclamo. Vuelve a intentarlo o escríbenos a reclamos@oqupa.com.' })
    expect(readAnswer({ status: 'refused', refusal: { code: 'not_available' } }).status).toBe('refused')
  })
})
