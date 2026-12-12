// PUB-10 — one listing's numbers in the concept's look (board w-numbers). The
// words and the arithmetic the page shows, in one place.
import { describe, it, expect } from 'vitest'
import { arrivalRows, busiestDayText, changeLine, longDay, numbersTitle, periodOptions } from '../numbers'

describe('numbersTitle', () => {
  it('names the property the way an owner says it', () => {
    expect(numbersTitle('casa', 'Castilla')).toBe('Números de tu casa en Castilla')
    expect(numbersTitle('local', 'Piura')).toBe('Números de tu local en Piura')
    expect(numbersTitle('habitacion', null)).toBe('Números de tu cuarto')
    expect(numbersTitle(null, 'Castilla')).toBe('Números de tu propiedad en Castilla')
  })
})

describe('longDay', () => {
  it('reads "8 de octubre", with the year only when it is not this year', () => {
    expect(longDay('2026-10-08', '2026-12-12')).toBe('8 de octubre')
    expect(longDay('2025-09-01', '2026-12-12')).toBe('1 de setiembre de 2025')
  })
})

describe('periodOptions', () => {
  it('the longest period reads "Todo" only when it holds everything we counted', () => {
    expect(periodOptions(true).map((o) => o.label)).toEqual(['7 días', '30 días', 'Todo'])
    expect(periodOptions(false).map((o) => o.label)).toEqual(['7 días', '30 días', '90 días'])
  })
})

describe('changeLine', () => {
  it('the plain difference against the period before, in digits', () => {
    expect(changeLine(312, 264, '30', null)).toEqual({ text: '+48 vs. mes anterior', up: true })
    expect(changeLine(5, 9, '7', null)).toEqual({ text: '−4 vs. semana anterior', up: false })
    expect(changeLine(3, 3, '30', null)).toEqual({ text: 'Igual que el mes anterior', up: null })
    expect(changeLine(3, 3, '7', null)).toEqual({ text: 'Igual que la semana anterior', up: null })
    expect(changeLine(10, 4, '90', null)).toEqual({ text: '+6 vs. 90 días anteriores', up: true })
  })

  it('0 stays 0 — a change from 0 is still a number (ADR-053/054)', () => {
    expect(changeLine(0, 2, '30', null)).toEqual({ text: '−2 vs. mes anterior', up: false })
    expect(changeLine(0, 0, '30', null)).toEqual({ text: 'Igual que el mes anterior', up: null })
  })

  it('nothing to compare: says when counting began, never a made-up change', () => {
    expect(changeLine(41, null, '30', '2026-11-05')).toEqual({ text: 'Contamos desde el 5 nov', up: null })
    expect(changeLine(41, undefined, '30', null)).toBeNull()
  })

  it('a number we do not record yet has no change', () => {
    expect(changeLine(null, 3, '30', '2026-11-05')).toBeNull()
  })
})

describe('busiestDayText', () => {
  it('names the day with the most opens', () => {
    expect(busiestDayText([{ day: '2026-11-23', seen: 2 }, { day: '2026-11-24', seen: 5 }, { day: '2026-11-25', seen: 1 }]))
      .toBe('El día con más: 24 nov, 5 veces.')
  })
  it('a tie names the latest day; one open is "1 vez"', () => {
    expect(busiestDayText([{ day: '2026-11-23', seen: 1 }, { day: '2026-11-24', seen: 1 }])).toBe('El día con más: 24 nov, 1 vez.')
  })
  it('no opens at all says so with a 0, the la/lo of the property', () => {
    expect(busiestDayText([{ day: '2026-11-23', seen: 0 }], 'departamento')).toBe('Ningún día lo abrieron: 0 veces en estos días.')
    expect(busiestDayText([{ day: '2026-11-23', seen: 0 }])).toBe('Ningún día la abrieron: 0 veces en estos días.')
  })
  it('no days: nothing to say', () => {
    expect(busiestDayText([])).toBeNull()
  })
})

describe('arrivalRows — Cómo llegaron adds up to the opens', () => {
  it('groups the recorded arrivals into the concept\'s rows and adds up to the opens', () => {
    const r = arrivalRows(
      { status: 'ok', kind: 'via', n: 41, parts: { direct: 31, whatsapp: 4, whatsapp_estado: 2, ficha_qr: 1, other: 3 } },
      41,
    )
    expect(r.kind).toBe('rows')
    if (r.kind !== 'rows') return
    expect(r.rows.map((x) => [x.label, x.value])).toEqual([
      ['Dentro de Oqupa', 31],
      ['Enlaces compartidos', 7],
      ['Directo u otros', 3],
    ])
    expect(r.rows.reduce((s, x) => s + x.value, 0)).toBe(41)
    expect(r.addsUp).toBe(true)
    // Which shared link worked stays visible (AN-03).
    expect(r.rows[1]?.detail).toBe('WhatsApp 4 · Estado de WhatsApp 2 · QR de la ficha 1')
  })

  it('opens with no recorded arrival get their own row instead of being guessed', () => {
    const r = arrivalRows({ status: 'ok', kind: 'via', n: 12, parts: { direct: 10, share: 2 } }, 20)
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows.map((x) => [x.label, x.value])).toEqual([
      ['Dentro de Oqupa', 10],
      ['Enlaces compartidos', 2],
      ['Directo u otros', 0],
      ['Sin dato', 8],
    ])
    expect(r.addsUp).toBe(true)
  })

  it('Google search shows as its own row only when someone came that way', () => {
    const r = arrivalRows({ status: 'ok', kind: 'via', n: 12, parts: { direct: 10, google: 2 } }, 12)
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows.map((x) => x.label)).toEqual(['Dentro de Oqupa', 'Enlaces compartidos', 'Búsqueda en Google', 'Directo u otros'])
  })

  it('an informe opened counts with the shared links', () => {
    const r = arrivalRows({ status: 'ok', kind: 'via', n: 10, parts: { direct: 8, owner_report: 2 } }, 10)
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows[1]).toMatchObject({ label: 'Enlaces compartidos', value: 2, detail: 'Informe al dueño 2' })
  })

  it('more recorded arrivals than opens: shows what was recorded and does not claim it adds up', () => {
    const r = arrivalRows({ status: 'ok', kind: 'via', n: 12, parts: { direct: 12 } }, 10)
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows.find((x) => x.label === 'Sin dato')).toBeUndefined()
    expect(r.addsUp).toBe(false)
  })

  it('before arrivals are recorded: app and web, which also add up to the opens', () => {
    const r = arrivalRows({ status: 'ok', kind: 'platform', n: 15, parts: { app: 10, web: 5 } }, 15)
    if (r.kind !== 'platform') throw new Error(r.kind)
    expect(r.rows.map((x) => [x.label, x.value])).toEqual([['En la app', 10], ['En la web', 5]])
  })

  it('too few: the ADR-058 note, never a chart of two people', () => {
    expect(arrivalRows({ status: 'too-few', n: 3, min: 10 }, 3)).toEqual({
      kind: 'thin',
      text: 'Necesitamos más datos: hay 3 vistas con origen y hacen falta al menos 10.',
    })
    expect(arrivalRows(undefined, 0).kind).toBe('thin')
  })
})
