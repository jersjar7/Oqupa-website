// PUB-10 — one listing's numbers in the concept's look (board w-numbers). The
// words and the arithmetic the page shows, in one place.
import { describe, it, expect } from 'vitest'
import { liveFrom, arrivalRows, busiestDayText, changeLine, comparison, longDay, noComparisonText, numbersTitle, periodOptions, previousFrom } from '../numbers'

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
    expect(changeLine(41, null, '30', '2026-11-05')).toEqual({ text: 'Sin comparación: contamos desde el 5 nov', up: null })
    expect(changeLine(41, undefined, '30', null)).toBeNull()
  })

  it('a number we do not record yet has no change', () => {
    expect(changeLine(null, 3, '30', '2026-11-05')).toBeNull()
  })
})

describe('noComparisonText', () => {
  it('one line for the four totals, with the article of the period', () => {
    expect(noComparisonText('30', '2026-11-05')).toBe('Sin comparación con el mes anterior: contamos desde el 5 nov.')
    expect(noComparisonText('7', '2026-11-05')).toBe('Sin comparación con la semana anterior: contamos desde el 5 nov.')
    expect(noComparisonText('90', '2026-11-05')).toBe('Sin comparación con los 90 días anteriores: contamos desde el 5 nov.')
  })
})

describe('comparison (review 1 #2)', () => {
  const b = { from: '2026-11-11', to: '2026-12-10', previous: { shown: 1, seen: 1, contacts: 0, saved: 0, whatsapp: null } }
  it('the period before is the same length, right before', () => {
    expect(previousFrom(b)).toBe('2026-10-12')
  })
  it('compares when the listing was published before the period before', () => {
    expect(comparison(b, '30', { isAll: false, publishedDay: '2026-10-01', countingSince: '2026-09-01' })).toEqual({ compare: true, note: null })
  })
  it('published inside the period before: its 0s are not growth', () => {
    expect(comparison(b, '30', { isAll: false, publishedDay: '2026-11-02', countingSince: '2026-09-01' }))
      .toEqual({ compare: false, note: 'Sin comparación con el mes anterior: la publicaste el 2 nov.' })
    expect(comparison(b, '30', { isAll: false, publishedDay: '2026-11-02', countingSince: null, propertyType: 'terreno' }).note)
      .toBe('Sin comparación con el mes anterior: lo publicaste el 2 nov.')
  })
  it('"Todo" never compares and says nothing', () => {
    expect(comparison(b, '90', { isAll: true, publishedDay: '2026-10-01', countingSince: '2026-09-01' })).toEqual({ compare: false, note: null })
  })
  it('no period before: when counting began', () => {
    expect(comparison({ ...b, previous: null }, '30', { isAll: false, publishedDay: null, countingSince: '2026-11-05' }))
      .toEqual({ compare: false, note: 'Sin comparación con el mes anterior: contamos desde el 5 nov.' })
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

  it('Facebook or Instagram (ads included) is its own row, never a shared link (review 2 #3)', () => {
    const r = arrivalRows({ status: 'ok', kind: 'via', n: 12, parts: { direct: 8, facebook: 3, share: 1 } }, 12)
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows.map((x) => [x.label, x.value])).toEqual([
      ['Dentro de Oqupa', 8], ['Enlaces compartidos', 1], ['Facebook o Instagram', 3], ['Directo u otros', 0],
    ])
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
    expect(r.rows.map((x) => [x.label, x.value])).toEqual([['En las apps (celular o TV)', 10], ['En la web', 5]])
    const short = arrivalRows({ status: 'ok', kind: 'platform', n: 15, parts: { app: 10, web: 5 } }, 18)
    if (short.kind !== 'platform') throw new Error(short.kind)
    expect(short.rows.map((x) => [x.label, x.value])).toEqual([['En las apps (celular o TV)', 10], ['En la web', 5], ['Sin dato', 3]])
  })

  it('too few: the ADR-058 note, never a chart of two people', () => {
    expect(arrivalRows({ status: 'too-few', n: 3, min: 10 }, 3)).toEqual({
      kind: 'thin',
      text: 'Necesitamos más datos: hay 3 vistas con origen y hacen falta al menos 10.',
    })
    expect(arrivalRows(undefined, 0).kind).toBe('thin')
  })
})

describe('liveFrom (review 3)', () => {
  const block = { from: '2026-11-05', to: '2026-11-09' }
  const series = { start: '2026-11-05', shown: [0, 3, 0, 0, 2], seen: [0, 1, 0, 0, 0], contacts: [0, 0, 0, 0, 0] }
  it('the period start when published before it', () => {
    expect(liveFrom(series, block, '2026-10-01')).toBe('2026-11-05')
  })
  it('the publication day when nothing was seen before it', () => {
    expect(liveFrom({ ...series, shown: [0, 0, 0, 0, 2], seen: [0, 0, 0, 0, 0] }, block, '2026-11-08')).toBe('2026-11-08')
  })
  it('the first day it was on screen when that is earlier (turned back on)', () => {
    expect(liveFrom(series, block, '2026-11-08')).toBe('2026-11-06')
  })
  it('never after the last day', () => {
    expect(liveFrom({ ...series, shown: [0, 0, 0, 0, 0], seen: [0, 0, 0, 0, 0] }, block, '2026-11-12')).toBe('2026-11-09')
  })
})
