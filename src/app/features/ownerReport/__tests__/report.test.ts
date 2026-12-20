import type { Places } from '@/app/features/analytics/types'
import { describe, it, expect } from 'vitest'
import {
  askAgainLine, hasSenderCookie, knownPlacesLine, markLines, parseReportId, periodLine, placeRows, preparedByLine,
  propertyTypeOfTitle, rangeLine, reportLabel, senderCookie, senderKeyFromHash, updatedLine, watchLine, zoneLines,
} from '../report'

// NEG-05 — the words and small rules of the page an owner opens
// (oqupa.com/informe/<reportId>). Concept screens m-w-report, m-w-report-2,
// m-w-report-off; spec 04 §4.

const ID = 'abcdefghijklmnopqrstuv'
const KEY = 'KEY_key-0123456789abcd'

describe('the link', () => {
  it('accepts only a 22-character report id', () => {
    expect(parseReportId(ID)).toBe(ID)
    expect(parseReportId('short')).toBeNull()
    expect(parseReportId(`${ID}x`)).toBeNull()
    expect(parseReportId('abcdefghijklmnopqrstu!')).toBeNull()
    expect(parseReportId(undefined)).toBeNull()
  })

  it('reads the sender key after #, and nothing else', () => {
    expect(senderKeyFromHash(`#${KEY}`)).toBe(KEY)
    expect(senderKeyFromHash('')).toBeNull()
    expect(senderKeyFromHash('#')).toBeNull()
    expect(senderKeyFromHash('#not a key')).toBeNull()
    expect(senderKeyFromHash(`#${KEY}&x`)).toBeNull()
  })
})

describe('the sender cookie', () => {
  it('is per report, kept only on that report\'s path, and read back', () => {
    const c = senderCookie(ID, true)
    expect(c).toContain(`oqupa_informe_${ID}=1`)
    expect(c).toContain(`path=/informe/${ID}`)
    expect(c).toContain('SameSite=Lax')
    expect(c).toContain('Secure')
    expect(c).toMatch(/max-age=\d+/)
    expect(senderCookie(ID, false)).not.toContain('Secure')
    expect(hasSenderCookie(`a=b; oqupa_informe_${ID}=1`, ID)).toBe(true)
    expect(hasSenderCookie('oqupa_informe_otherotherotherotherot=1', ID)).toBe(false)
    expect(hasSenderCookie('', ID)).toBe(false)
  })
})

describe('the header', () => {
  it('knows the kind of property from the title the server sends', () => {
    expect(propertyTypeOfTitle('Casa en Los Ejidos')).toBe('casa')
    expect(propertyTypeOfTitle('Departamento en Castilla')).toBe('departamento')
    expect(propertyTypeOfTitle('Local Comercial en Piura')).toBe('local')
    expect(propertyTypeOfTitle('Habitación')).toBe('habitacion')
    expect(propertyTypeOfTitle('Propiedad en Piura')).toBeNull()
    expect(propertyTypeOfTitle('Casablanca en Piura')).toBeNull()
  })

  it('says whose report it is', () => {
    expect(reportLabel('casa')).toBe('Informe de tu casa')
    expect(reportLabel('departamento')).toBe('Informe de tu departamento')
    expect(reportLabel(null)).toBe('Informe de tu propiedad')
    expect(reportLabel('habitacion')).toBe('Informe de tu cuarto')
  })

  it('says who prepared it and who sees when it is opened', () => {
    const both = { firstName: 'Lucía', inmName: 'Sol del Norte' }
    expect(preparedByLine(both)).toBe('Preparado por Lucía · Sol del Norte')
    expect(watchLine(both)).toBe('Sol del Norte ve cuándo abres este informe.')
    const person = { firstName: 'Lucía', inmName: null }
    expect(preparedByLine(person)).toBe('Preparado por Lucía')
    expect(watchLine(person)).toBe('Lucía ve cuándo abres este informe.')
    const company = { firstName: null, inmName: 'Sol del Norte' }
    expect(preparedByLine(company)).toBe('Preparado por Sol del Norte')
    expect(watchLine(company)).toBe('Sol del Norte ve cuándo abres este informe.')
    expect(preparedByLine({ firstName: null, inmName: null })).toBeNull()
    expect(preparedByLine(null)).toBeNull()
    expect(watchLine(null)).toBe('Quien te lo envió ve cuándo abres este informe.')
  })

  it('names the period', () => {
    expect(periodLine(7)).toBe('Últimos 7 días')
    expect(periodLine(30)).toBe('Últimos 30 días')
    expect(periodLine(90)).toBe('Últimos 90 días')
  })

  it('says when the numbers were updated, in Lima time', () => {
    const now = new Date('2026-12-12T15:00:00Z') // 10:00 in Lima
    expect(updatedLine('2026-12-12T09:31:00Z', now)).toBe('Actualizado hoy, 4:31')
    expect(updatedLine('2026-12-11T09:31:00Z', now)).toBe('Actualizado ayer, 4:31')
    expect(updatedLine('2026-12-05T09:31:00Z', now)).toBe('Actualizado el 5 dic, 4:31')
    // 03:00 UTC on the 12th is still the 11th in Lima
    expect(updatedLine('2026-12-12T03:00:00Z', now)).toBe('Actualizado ayer, 22:00')
    expect(updatedLine(null, now)).toBeNull()
    expect(updatedLine('not a date', now)).toBeNull()
  })

  it('writes the chart\'s days', () => {
    expect(rangeLine('2026-11-07', '2026-12-06')).toBe('7 nov – 6 dic')
  })
})

describe('Desde dónde la abrieron', () => {
  it('lists districts by name, then places outside Piura, most first', () => {
    const rows = placeRows({
      status: 'ok', n: 12, since: '2026-11-01',
      districts: { PE200104: 3, PE200101: 4 },
      away: { Lima: 3, 'Otros lugares': 4 },
    })
    expect(rows).toEqual([
      { label: 'Piura', value: 4 },
      { label: 'Castilla', value: 3 },
      { label: 'Lima', value: 3 },
      { label: 'Otros lugares', value: 4 },
    ])
  })

  it('has no rows when the server has too few', () => {
    expect(placeRows({ status: 'too-few', n: 2, min: 3 })).toBeNull()
    expect(placeRows(undefined)).toBeNull()
  })

  it('says how many people it knows the place of (VAR-07 worst case)', () => {
    expect(knownPlacesLine(84)).toBe('Sabemos el lugar de 84 personas. Solo lugares con 3\u00a0o\u00a0más.')
    expect(knownPlacesLine(1200)).toBe('Sabemos el lugar de 1,200 personas. Solo lugares con 3\u00a0o\u00a0más.')
  })

  it('never shows a district code it cannot name', () => {
    expect(placeRows({ status: 'ok', n: 3, since: 'x', districts: { PE999999: 3 }, away: {} })).toEqual([])
  })
})

describe('Precio por m²', () => {
  it('writes soles as "S/." (Jerson-approved, everywhere)', () => {
    const lines = zoneLines({
      status: 'ok', n: 7, mine: 1895, median: 1010, step: 100, pct: 10, bins: [], district: 'Piura', usdRate: 3.47,
    }, 'casa', 'venta')
    expect(lines?.mine).toBe('S/.\u00a01,895')
    expect(lines?.zone).not.toMatch(/S\/(?!\.)/)
  })

  it('shows the owner screen\'s comparison, saying what it compares with', () => {
    const lines = zoneLines({
      status: 'ok', n: 7, mine: 2640, median: 2400, step: 100, pct: 10, bins: [], district: 'Castilla', usdRate: 3.75,
    }, 'casa', 'venta')
    expect(lines).toEqual({
      mine: 'S/.\u00a02,640',
      zone: 'Casas en venta en Castilla: S/.\u00a02,400 por m², la mediana de 7 (precios pedidos, no de venta; dólares a S/.\u00a03.75).',
    })
  })

  it('reads rent and other kinds of property', () => {
    const lines = zoneLines({
      status: 'ok', n: 5, mine: 30, median: 28, step: 1, pct: 7, bins: [], district: 'Piura', usdRate: 3.75,
    }, 'departamento', 'alquiler')
    // No "al mes": a rent can be per night (a lodging), and the answer does not say which.
    expect(lines?.mine).toBe('S/.\u00a030')
    expect(lines?.zone).toBe('Departamentos en alquiler en Piura: S/.\u00a028 por m², la mediana de 5 (alquileres pedidos, no cerrados; dólares a S/.\u00a03.75).')
    expect(zoneLines({
      status: 'ok', n: 5, mine: 30, median: 28, step: 1, pct: 7, bins: [], district: null, usdRate: 3.75,
    }, null, 'venta')?.zone).toBe('Propiedades parecidas en venta en la zona: S/.\u00a028 por m², la mediana de 5 (precios pedidos, no de venta; dólares a S/.\u00a03.75).')
  })

  it('is null when the server has no comparison', () => {
    expect(zoneLines({ status: 'too-few', n: 2, min: 5 }, 'casa', 'venta')).toBeNull()
    expect(zoneLines({ status: 'needs-area' }, 'casa', 'venta')).toBeNull()
    expect(zoneLines({ status: 'not-recorded' }, 'casa', 'venta')).toBeNull()
    expect(zoneLines(undefined, 'casa', 'venta')).toBeNull()
  })
})

describe('price changes on the daily line', () => {
  it('says them in the third person: the owner reading it did not change the price', () => {
    expect(markLines([
      { day: '2026-11-24', kind: 'price-down' },
      { day: '2026-12-01', kind: 'price-up' },
    ])).toEqual(['24 nov: bajó el precio', '1 dic: subió el precio'])
    expect(markLines(undefined)).toEqual([])
  })
})

describe('when the report is gone', () => {
  it('says whom to ask for a new one', () => {
    expect(askAgainLine({ firstName: 'Lucía', inmName: 'Sol del Norte' })).toBe('Pídele a Lucía uno nuevo.')
    expect(askAgainLine({ firstName: null, inmName: 'Sol del Norte' })).toBe('Pídele a Sol del Norte uno nuevo.')
    expect(askAgainLine({ firstName: null, inmName: null })).toBe('Pídele uno nuevo a quien te lo envió.')
    expect(askAgainLine(null)).toBe('Pídele uno nuevo a quien te lo envió.')
  })
})

describe('PE-08 — the owner link says where people are from: the departamento\'s districts, the rest of Peru by departamento', () => {
  const names = {
    district: (c: string) => ({ PE130101: 'Trujillo', PE200104: 'Castilla' } as Record<string, string>)[c] ?? null,
    department: (c: string) => ({ PE13: 'La Libertad', PE15: 'Lima' } as Record<string, string>)[c] ?? null,
  }
  const places = {
    status: 'ok', n: 12, since: 'x', districts: { PE130101: 5 }, away: {},
    national: { frame: 'PE13', districts: { PE130101: 5 }, otherDistricts: 3, departments: { PE15: 4 }, otherDepartments: 0, abroad: 3, away: {} },
  } as unknown as Places

  it('districts of the framed departamento, then departamentos, then Fuera del Perú; never a district of another departamento', () => {
    expect(placeRows(places, names)).toEqual([
      { label: 'Trujillo', value: 5 },
      { label: 'Otros distritos de La Libertad', value: 3 },
      { label: 'Lima', value: 4 },
      { label: 'Fuera del Perú', value: 3 },
    ])
  })

  it('without names (or without the three parts) it reads as before', () => {
    expect(placeRows(places)).toEqual([]) // Trujillo is not in Piura's list: nothing is named without the national names
  })
})
