// ACC-03 — the RUC checks the screen makes before asking the server, and the
// public name it suggests from SUNAT's legal name. The local check is the
// server's checkRuc (oqupa/functions, ACC-04): 11 digits, prefix 10/15/16/17/20,
// weights 5 4 3 2 7 6 5 4 3 2, d = 11 - (sum % 11), 10 -> 0, 11 -> 1.
// Every RUC here is synthetic (made-up digits with a computed check digit).
import { describe, it, expect } from 'vitest'
import { checkRuc, isValidRuc, onlyDigits, suggestPublicName, estadoSentence, standingLine } from '../ruc'

describe('checkRuc', () => {
  it.each([
    '20999999931', '20999999957', '20999999922', '20999999914', '20999999906', '10999999919',
  ])('a well-formed RUC passes: %s', (ruc) => {
    expect(checkRuc(ruc)).toBe('ok')
    expect(isValidRuc(ruc)).toBe(true)
  })

  it('check digit 10 becomes 0 (20999999060) and 11 becomes 1 (20999999001)', () => {
    // 2099999906: 11 - (sum % 11) = 10 → check digit 0
    expect(checkRuc('20999999060')).toBe('ok')
    // 2099999900: 11 - (sum % 11) = 11 → check digit 1
    expect(checkRuc('20999999001')).toBe('ok')
  })

  it('a wrong last digit is check_digit', () => {
    expect(checkRuc('20999999958')).toBe('check_digit')
    expect(isValidRuc('20999999958')).toBe(false)
  })

  it('a prefix outside 10, 15, 16, 17, 20 is prefix', () => {
    expect(checkRuc('30111111112')).toBe('prefix')
    expect(checkRuc('11111111111')).toBe('prefix')
  })

  it('anything but 11 digits is format', () => {
    expect(checkRuc('')).toBe('format')
    expect(checkRuc('2099999995')).toBe('format')
    expect(checkRuc('209999999570')).toBe('format')
    expect(checkRuc('2099999995a')).toBe('format')
    expect(checkRuc(' 20999999957')).toBe('format')
  })
})

describe('onlyDigits', () => {
  it('keeps digits, drops the rest, at most 11', () => {
    expect(onlyDigits('20-999 999.957')).toBe('20999999957')
    expect(onlyDigits('2099999995799')).toBe('20999999957')
    expect(onlyDigits('abc')).toBe('')
  })
})

describe('suggestPublicName', () => {
  const RUC20 = '20999999957'

  it('keeps Roman numerals in capitals (staging proof 2026-12-13)', () => {
    expect(suggestPublicName('INVERSIONES SOL DE PRUEBA II S.A.C.', RUC20)).toBe('Inversiones Sol de Prueba II')
    expect(suggestPublicName('PRUEBA NORTE XIV E.I.R.L.', RUC20)).toBe('Prueba Norte XIV')
    expect(suggestPublicName('PRUEBA IV Y VI S.R.L.', RUC20)).toBe('Prueba IV y VI')
    // Not numerals: ordinary words made only of those letters stay Title Case.
    expect(suggestPublicName('MIX CIVIL S.A.C.', RUC20)).toBe('Mix Civil')
  })

  it('drops the company form and writes it in Title Case', () => {
    expect(suggestPublicName('BRISA DEL VALLE INMOBILIARIA S.A.C.', RUC20)).toBe('Brisa del Valle Inmobiliaria')
  })

  it.each([
    ['CASAS ARENA SAC', 'Casas Arena'],
    ['CASAS ARENA S.A.', 'Casas Arena'],
    ['CASAS ARENA S.A.A.', 'Casas Arena'],
    ['CASAS ARENA S.R.L.', 'Casas Arena'],
    ['CASAS ARENA SRL', 'Casas Arena'],
    ['CASAS ARENA E.I.R.L.', 'Casas Arena'],
    ['CASAS ARENA EIRL', 'Casas Arena'],
    ['CASAS ARENA S.C.R.L.', 'Casas Arena'],
    ['CASAS ARENA S. A. C.', 'Casas Arena'],
    ['CASAS ARENA S.A.C', 'Casas Arena'],
    ['CASAS ARENA SOCIEDAD', 'Casas Arena Sociedad'],
    ['CASAS ARENA, S.A.C.', 'Casas Arena'],
    ['casas arena s.a.c.', 'Casas Arena'],
  ])('%s → %s', (legal, expected) => {
    expect(suggestPublicName(legal, RUC20)).toBe(expected)
  })

  it('only a trailing form: SAC inside the name stays', () => {
    expect(suggestPublicName('SAC MIRADOR INMUEBLES', RUC20)).toBe('Sac Mirador Inmuebles')
  })

  it('collapses spaces', () => {
    expect(suggestPublicName('  LOMAS    DE   ARENA   S.A.C.  ', RUC20)).toBe('Lomas de Arena')
  })

  it('particles stay lower case, except as the first word', () => {
    expect(suggestPublicName('LA CASA DE LOS ALGARROBOS Y DEL RIO E HIJOS SRL', RUC20))
      .toBe('La Casa de los Algarrobos y del Rio e Hijos')
    expect(suggestPublicName('DE LA COSTA LAS PALMAS SAC', RUC20)).toBe('De la Costa las Palmas')
  })

  it('keeps accents and Ñ', () => {
    expect(suggestPublicName('CAÑAVERAL ÁREAS S.A.C.', RUC20)).toBe('Cañaveral Áreas')
  })

  it('never for a RUC 10 (a person\'s own name)', () => {
    expect(suggestPublicName('PEREZ GOMEZ ANA', '10999999919')).toBeNull()
  })

  it('nothing left → no suggestion', () => {
    expect(suggestPublicName('S.A.C.', RUC20)).toBeNull()
    expect(suggestPublicName('   ', RUC20)).toBeNull()
  })
})

describe('SUNAT lines', () => {
  it('estado in sentence case', () => {
    expect(estadoSentence('BAJA DE OFICIO')).toBe('Baja de oficio')
    expect(estadoSentence('SUSPENSION TEMPORAL')).toBe('Suspension temporal')
    expect(estadoSentence('  ')).toBe('')
  })

  it('Activo · Habido / Activo · No habido', () => {
    expect(standingLine(true)).toBe('Activo · Habido')
    expect(standingLine(false)).toBe('Activo · No habido')
  })
})
