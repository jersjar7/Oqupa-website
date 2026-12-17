// PUB-28: the team home's words — which queue a case id belongs to, which
// queues a person has, and how a due time reads in Lima.
import { describe, it, expect } from 'vitest'
import {
  areaOfCaseId, dueLabel, dueToday, kindOfCaseId, QUEUE_AREAS, QUEUE_KINDS, queueAreasOf, teamAreasOf, todayLine,
} from '../opsWords'

// Tue 15 Dec 2026, 10:40 Lima (UTC−5) = 15:40 UTC.
// A pinned copy of oqupa/functions lib/ops-queues.js QUEUE_KINDS (kind → area).
const SERVER_KINDS = {
  'identity.review': 'identity', 'ruc.check': 'verification', 'mvcs.check': 'verification',
  report: 'moderation', takedown: 'moderation', 'libro.hoja': 'reclamos',
  'data.access': 'privacy', 'data.correction': 'privacy', 'data.deletion': 'privacy',
}

const NOW = Date.UTC(2026, 11, 15, 15, 40)
const lima = (d: number, h: number, m: number) => Date.UTC(2026, 11, d, h + 5, m)

describe('case ids', () => {
  it('the kind is what comes before the first underscore; subject ids may hold more', () => {
    expect(kindOfCaseId('libro.hoja_000000004-2026')).toBe('libro.hoja')
    expect(kindOfCaseId('mvcs.check_ab_cd')).toBe('mvcs.check')
    expect(areaOfCaseId('report_L1')).toBe('moderation')
    expect(areaOfCaseId('data.deletion_u1')).toBe('privacy')
  })

  it('an id naming no queue kind has no area', () => {
    for (const id of ['', '_x', 'nothing', 'constructor_x', 'toString_x', 'sales_x', 'libro.hoja']) {
      expect(areaOfCaseId(id)).toBeNull()
    }
  })

  it('the kinds and areas match the server engine (spec 17 §4)', () => {
    expect(Object.fromEntries(Object.entries(QUEUE_KINDS).map(([k, v]) => [k, v.area]))).toEqual(SERVER_KINDS)
    expect([...new Set(Object.values(SERVER_KINDS))].sort()).toEqual([...QUEUE_AREAS].sort())
  })
})

describe('whose queues', () => {
  it('Jerson (admin@) has every queue; Branko only Ventas, which has none; Sarah nothing', () => {
    expect(queueAreasOf('admin@oqupa.com')).toEqual(['identity', 'verification', 'reclamos', 'moderation', 'privacy'])
    expect(queueAreasOf('ADMIN@oqupa.com')).toHaveLength(5)
    expect(teamAreasOf('bbarba@oqupa.com')).toEqual(['sales'])
    expect(queueAreasOf('bbarba@oqupa.com')).toEqual([])
    expect(teamAreasOf('sarahwalkerdev@gmail.com')).toEqual([])
    expect(queueAreasOf(null)).toEqual([])
  })
})

describe('due times in Lima', () => {
  it('past is Vencido, today shows the hour, tomorrow says Mañana, later the date', () => {
    expect(dueLabel(lima(14, 10, 40), NOW)).toEqual({ text: 'Vencido', tone: 'late' })
    expect(dueLabel(lima(15, 15, 10), NOW)).toEqual({ text: 'Hoy 15:10', tone: 'today' })
    expect(dueLabel(lima(16, 7, 40), NOW)).toEqual({ text: 'Mañana 7:40', tone: 'later' })
    expect(dueLabel(lima(18, 10, 40), NOW)).toEqual({ text: 'vie 18 dic 10:40', tone: 'later' })
    expect(dueLabel(null, NOW).text).toBe('Sin plazo')
  })

  it('today is the Lima calendar day, not the UTC one', () => {
    // 23:30 Lima on the 15th is already the 16th in UTC.
    expect(dueToday(lima(15, 23, 30), NOW)).toBe(true)
    expect(dueToday(lima(16, 0, 10), NOW)).toBe(false)
    expect(todayLine(NOW)).toBe('Martes 15 de diciembre · 10:40')
  })
})

// PUB-35: a report or owner takedown opens on its own page; its row is named by the listing.
import { decisionHref as hrefOf, rowSubject as subjectOf } from '../opsWords'
describe('reports and takedowns (PUB-35)', () => {
  it('decide on /app/equipo-oqupa/reportes/:caseId, named by the listing when the server described it', () => {
    expect(hrefOf({ kind: 'report', caseId: 'report_L1' })).toBe('/app/equipo-oqupa/reportes/report_L1')
    expect(hrefOf({ kind: 'takedown', caseId: 'takedown_L1' })).toBe('/app/equipo-oqupa/reportes/takedown_L1')
    expect(subjectOf({ subject: { type: 'listing', id: 'L1' }, report: { label: 'Casa en venta en Castilla' } })).toBe('Casa en venta en Castilla')
    expect(subjectOf({ subject: { type: 'listing', id: 'L1' } })).toBe('Publicación L1')
  })
})
