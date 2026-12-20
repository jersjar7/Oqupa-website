import { describe, it, expect } from 'vitest'
import {
  applicationFields, countLabel, districtsSummary, isValidMvcsNumber, mvcsInput, normalizeMvcsNumber,
  soyAsesorSchema, yearsFor, MESSAGES,
} from '../soyAsesor'

// DISC-23 — the step-1 answers as the rules accept them (Oqupa-Platform
// tests/realtor-mvcs-rules.test.js pins the same pattern on the server side).

const VALID = { districts: ['Castilla', 'Piura'], experience: '1to5', mvcsNumber: '05190', worksWith: 'independent', inmRuc: '' }
const RUC = '20100047218' // passes the check digit

const issues = (input: object) => {
  const r = soyAsesorSchema.safeParse(input)
  return r.success ? [] : r.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`)
}

describe('soyAsesorSchema', () => {
  it('accepts the concept example', () => {
    expect(issues(VALID)).toEqual([])
  })

  it('needs at least one district, from the official list', () => {
    expect(issues({ ...VALID, districts: [] })).toEqual([`districts: ${MESSAGES.districts}`])
    expect(issues({ ...VALID, districts: ['El Chipe'] })).toEqual(['districts: Elige los distritos de la lista.'])
  })

  it('needs one of the three experience answers', () => {
    expect(issues({ ...VALID, experience: '' })).toEqual([`experience: ${MESSAGES.experience}`])
    expect(issues({ ...VALID, experience: '10+' })).toEqual([`experience: ${MESSAGES.experience}`])
  })

  it.each(['', '12', 'ABCDE', '1234567890123', '05.190'])('refuses the MVCS number %p', (n) => {
    expect(issues({ ...VALID, mvcsNumber: n })).toEqual([`mvcsNumber: ${MESSAGES.mvcs}`])
  })

  it('stores the number as the rules accept it: spaces out, capitals', () => {
    const r = soyAsesorSchema.parse({ ...VALID, mvcsNumber: ' pn 0123 ' })
    expect(r.mvcsNumber).toBe('PN0123')
  })

  it('needs the answer to independent or not', () => {
    expect(issues({ ...VALID, worksWith: '' })).toEqual([`worksWith: ${MESSAGES.worksWith}`])
  })

  it('with an inmobiliaria, needs a real RUC; independent ignores it', () => {
    expect(issues({ ...VALID, worksWith: 'inmobiliaria', inmRuc: '2010004721' })).toEqual([`inmRuc: ${MESSAGES.ruc}`])
    expect(issues({ ...VALID, worksWith: 'inmobiliaria', inmRuc: '20100047219' })).toEqual([`inmRuc: ${MESSAGES.ruc}`])
    expect(issues({ ...VALID, worksWith: 'inmobiliaria', inmRuc: RUC })).toEqual([])
    expect(issues({ ...VALID, worksWith: 'independent', inmRuc: 'x' })).toEqual([])
  })
})

describe('applicationFields', () => {
  it('independent: no RUC is written', () => {
    const f = applicationFields(soyAsesorSchema.parse({ ...VALID, inmRuc: RUC }))
    expect(f).toEqual({
      serviceZones: ['Castilla', 'Piura'],
      yearsExperience: 3,
      experienceRange: '1to5',
      mvcsNumber: '05190',
      worksWith: 'independent',
    })
  })

  it('with an inmobiliaria: its RUC', () => {
    const f = applicationFields(soyAsesorSchema.parse({ ...VALID, worksWith: 'inmobiliaria', inmRuc: RUC }))
    expect(f).toMatchObject({ worksWith: 'inmobiliaria', inmRuc: RUC })
  })

  it('never carries a confirmation', () => {
    const f = applicationFields(soyAsesorSchema.parse(VALID)) as Record<string, unknown>
    for (const k of ['mvcs', 'mvcsState', 'mvcsConfirmed', 'publishedNumber']) expect(k in f).toBe(false)
  })
})

describe('helpers', () => {
  it('years: the representative number the app and the email read', () => {
    expect([yearsFor('lt1'), yearsFor('1to5'), yearsFor('gt5')]).toEqual([0, 3, 7])
  })
  it('the number box keeps letters, digits and a hyphen, at most 12', () => {
    expect(mvcsInput('pn-05 190<')).toBe('PN-05190')
    expect(mvcsInput('1234567890123456')).toBe('123456789012')
  })
  it('a number needs a digit', () => {
    expect(isValidMvcsNumber(normalizeMvcsNumber('05190'))).toBe(true)
    expect(isValidMvcsNumber('ABC')).toBe(false)
  })
  it('the districts in the official order; the count in words', () => {
    expect(districtsSummary(['Castilla', 'Piura'])).toBe('Piura, Castilla')
    expect(countLabel(1)).toBe('1 distrito')
    expect(countLabel(2)).toBe('2 distritos')
  })
})

// PE-06 (ADR-096): with `peruWide` on the picker gives official codes of any
// departamento; the names (switch off, Piura) still pass. Never anything else.
describe('PE-06: districts of all of Peru', () => {
  it('codes of Arequipa and Piura are accepted; the application stores them sorted', () => {
    const r = soyAsesorSchema.parse({ ...VALID, districts: ['PE040126', 'PE040103', 'PE200104'] })
    expect(applicationFields(r).serviceZones).toEqual(['PE040103', 'PE040126', 'PE200104'])
  })
  it('a code no district has, or a code-shaped word, is refused', () => {
    expect(issues({ ...VALID, districts: ['PE209999'] })).toEqual(['districts: Elige los distritos de la lista.'])
    expect(issues({ ...VALID, districts: ['040103'] })).toEqual(['districts: Elige los distritos de la lista.'])
  })
  it('at most 65 districts (hostile review r1 #6)', () => {
    const many = Array.from({ length: 66 }, (_, i) => `PE0401${String(i % 29 + 1).padStart(2, '0')}`)
    expect(soyAsesorSchema.safeParse({ ...VALID, districts: many }).success).toBe(false)
  })
  it('a Piura application by name is unchanged', () => {
    expect(applicationFields(soyAsesorSchema.parse(VALID)).serviceZones).toEqual(['Castilla', 'Piura'])
  })
})
