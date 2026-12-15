// NEG-24 — the Equipo arithmetic: asesores by name, never by a number; the
// lines (with «Sin asesor») add up to the inmobiliaria's own totals; nothing
// made up.
import { describe, it, expect } from 'vitest'
import { claimsUsed, equipoTable, memberAnalyticsFrom, sumSources, teamAnalyticsFrom } from '../teamAnalytics'

const P = (shown: number, seen: number, saved: number, whatsapp: number | null) => ({
  from: '2026-11-14', to: '2026-12-13', totals: { shown, seen, saved, whatsapp }, previous: null,
})
const periods = (shown: number, seen: number, saved: number, whatsapp: number | null) =>
  ({ 7: P(shown, seen, saved, whatsapp), 30: P(shown, seen, saved, whatsapp), 90: P(shown, seen, saved, whatsapp) })

const doc = () => ({
  today: '2026-12-14', dataTo: '2026-12-13', countingSince: { counts: '2026-11-05', whatsapp: '2026-11-05' },
  activeListings: 6,
  periods: periods(1000, 80, 9, 6),
  series: { start: '2026-11-05', shown: [1, 2], seen: [0, 1] },
  // Out of order on purpose: the page keeps the name order whatever arrives.
  asesores: [
    { uid: 'z', name: 'Lucía Paredes', activeListings: 3, periods: periods(600, 50, 5, 4) },
    { uid: 'a', name: 'andrea Seminario', activeListings: 1, periods: periods(0, 0, 0, 0) },
    { uid: 'd', name: 'Diego Ramírez', activeListings: 2, periods: periods(300, 20, 3, 2) },
  ],
  others: { activeListings: 0, periods: periods(100, 10, 1, 0) },
})

describe('teamAnalyticsFrom', () => {
  it('asesores sorted by name, accents and case ignored — never by a number', () => {
    const t = teamAnalyticsFrom('inmA', doc())!
    expect(t.asesores.map((a) => a.name)).toEqual(['andrea Seminario', 'Diego Ramírez', 'Lucía Paredes'])
  })
  it('a document without its 30 days is no page, never zeros', () => {
    expect(teamAnalyticsFrom('inmA', { ...doc(), periods: {} })).toBeNull()
    expect(teamAnalyticsFrom('inmA', null)).toBeNull()
  })
})

describe('equipoTable', () => {
  it('the lines and «Sin asesor» add up to the inmobiliaria — the plan\'s gate', () => {
    const t = equipoTable(teamAnalyticsFrom('inmA', doc())!, '30', 'Sol del Norte')
    expect(t.addsUp).toBe(true)
    expect(t.total.counts).toEqual({ shown: 1000, seen: 80, saved: 9, whatsapp: 6 })
    expect(t.others?.name).toBe('Sin asesor')
    const sum = [...t.rows, t.others!].reduce((s, r) => s + r.counts.seen, 0)
    expect(sum).toBe(t.total.counts.seen)
  })
  it('an asesor with nothing counted keeps her 0s (0 stays 0)', () => {
    const t = equipoTable(teamAnalyticsFrom('inmA', doc())!, '30', 'Sol del Norte')
    expect(t.rows[0]!.counts).toEqual({ shown: 0, seen: 0, saved: 0, whatsapp: 0 })
  })
  it('says when the lines do not add up (never hides it)', () => {
    const d = doc()
    d.periods = periods(999, 80, 9, 6)
    expect(equipoTable(teamAnalyticsFrom('inmA', d)!, '30', 'X').addsUp).toBe(false)
  })
  it('«Sin asesor» only when it holds something', () => {
    const d = doc()
    d.others = { activeListings: 0, periods: periods(0, 0, 0, 0) }
    d.periods = periods(900, 70, 8, 6)
    const t = equipoTable(teamAnalyticsFrom('inmA', d)!, '30', 'X')
    expect(t.others).toBeNull()
    expect(t.addsUp).toBe(true)
  })
  it('WhatsApp not recorded stays null, never a made-up 0', () => {
    const d = doc()
    d.periods = periods(1000, 80, 9, null)
    d.asesores.forEach((a) => { a.periods = periods(a.periods[30].totals.shown, a.periods[30].totals.seen, a.periods[30].totals.saved, null) })
    d.others = { activeListings: 0, periods: periods(100, 10, 1, null) }
    const t = equipoTable(teamAnalyticsFrom('inmA', d)!, '30', 'X')
    expect(t.total.counts.whatsapp).toBeNull()
    expect(t.rows.every((r) => r.counts.whatsapp === null)).toBe(true)
  })
})

describe('equipoTable names', () => {
  it('a row without a name takes the team\'s name and keeps the name order', () => {
    const d = doc()
    d.asesores.push({ uid: 'q', name: null as unknown as string, activeListings: 0, periods: periods(0, 0, 0, 0) })
    const t = equipoTable(teamAnalyticsFrom('inmA', d)!, '30', 'X', { q: 'Carla Zapata' })
    expect(t.rows.map((r) => r.name)).toEqual(['andrea Seminario', 'Carla Zapata', 'Diego Ramírez', 'Lucía Paredes'])
    expect(equipoTable(teamAnalyticsFrom('inmA', d)!, '30', 'X').rows[0]!.name).toBe('Sin nombre')
  })
})

describe('memberAnalyticsFrom', () => {
  it('reads her own row; malformed is null', () => {
    const r = memberAnalyticsFrom({ inmId: 'inmA', uid: 'z', name: 'Lucía', activeListings: 3, periods: periods(600, 50, 5, 4) })
    expect(r?.periods['7']?.totals.seen).toBe(50)
    expect(memberAnalyticsFrom({ inmId: 'inmA', periods: periods(1, 1, 1, 1) })).toBeNull()
  })
})

describe('sumSources', () => {
  it('adds up only what each listing recorded; nothing recorded is thin, never 0 rows', () => {
    const s = sumSources([
      { status: 'ok', kind: 'via', n: 12, parts: { direct: 8, whatsapp: 4 } },
      { status: 'ok', kind: 'via', n: 10, parts: { direct: 6, google: 4 } },
      { status: 'too-few', n: 3, min: 10 },
      null,
    ])
    expect(s).toEqual({ status: 'ok', kind: 'via', n: 22, parts: { direct: 14, whatsapp: 4, google: 4 } })
    expect(sumSources([null, { status: 'not-recorded' }]).status).not.toBe('ok')
  })
})

describe('claimsUsed', () => {
  const now = new Date('2026-12-14T15:00:00Z')
  it('this month\'s counter; an earlier month is 0', () => {
    expect(claimsUsed({ claimsThisMonth: 3, claimMonth: '2026-12' }, now)).toBe(3)
    expect(claimsUsed({ claimsThisMonth: 5, claimMonth: '2026-11' }, now)).toBe(0)
    expect(claimsUsed(null, now)).toBe(0)
  })
})
