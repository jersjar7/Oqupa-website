// PRO-14 — the words of an independent asesor's Negocio (w-resumen-indep) and
// of Visitas with none yet (w-visitas-empty), from the data they are made of.
import { describe, it, expect } from 'vitest'
import { hoursSummary, leadsTitle, nextVisitOf, topRows, usedLine, W } from '../negocioFreeWords'
import type { AgendaVisit, VisitHours } from '@/app/features/visitas/visitasService'
import type { Row } from '@/app/features/negocio/services/negocioService'

describe('leadsTitle', () => {
  it('names the district when every owner asking is in one', () => {
    expect(leadsTitle(2, ['Castilla', 'Castilla'])).toBe('2 dueños piden ayuda en Castilla')
    expect(leadsTitle(1, ['Piura'])).toBe('1 dueño pide ayuda en Piura')
  })
  it('no district when they are in several, or none is known', () => {
    expect(leadsTitle(3, ['Castilla', 'Piura', 'Castilla'])).toBe('3 dueños piden ayuda')
    expect(leadsTitle(2, ['', ''])).toBe('2 dueños piden ayuda')
  })
})

describe('usedLine', () => {
  it('as drawn: «Usaste 0 de 1 este mes»', () => {
    expect(usedLine(0, 1)).toBe('Usaste 0 de 1 este mes')
    expect(usedLine(2, 5)).toBe('Usaste 2 de 5 este mes')
  })
})

const v = (start: string, over: Partial<AgendaVisit> = {}): AgendaVisit => ({
  visitId: start, version: 1, accountKey: 'me', listingId: 'l1', leadId: null, start, end: start,
  local: '', buyerName: 'Rosa Medina', bookedVia: 'asesor', bookedAt: null, reminderAt: null, reminderSentAt: null, handover: null,
  listing: { title: 'Depto. en Castilla', photo: null, active: true, district: 'Castilla', operationType: 'venta', price: null, currency: null, propertyType: 'departamento', bedrooms: null, areaM2: null },
  ...over,
})

describe('nextVisitOf', () => {
  const now = new Date('2026-12-17T15:00:00Z') // 10:00 Lima
  it('the first one still to come', () => {
    const out = nextVisitOf([v('2026-12-17T14:00:00Z'), v('2026-12-18T22:00:00Z'), v('2026-12-20T15:00:00Z')], now)
    expect(out?.start).toBe('2026-12-18T22:00:00Z')
  })
  it('none to come: null', () => {
    expect(nextVisitOf([v('2026-12-16T14:00:00Z')], now)).toBeNull()
    expect(nextVisitOf([], now)).toBeNull()
  })
})

describe('hoursSummary', () => {
  const r = (from: string, to: string) => [{ from, to }]
  const week = (w: Partial<VisitHours['weekly']>): VisitHours => ({
    weekly: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [], ...w }, slotMinutes: 30, bufferMinutes: 0, version: 1,
  })
  it('as drawn: «Lun a sáb · 9:00 a 18:00»', () => {
    const h = week({ mon: r('09:00', '18:00'), tue: r('09:00', '18:00'), wed: r('09:00', '18:00'), thu: r('09:00', '18:00'), fri: r('09:00', '18:00'), sat: r('09:00', '18:00') })
    expect(hoursSummary(h)).toBe('Lun a sáb · 9:00 a 18:00')
  })
  it('days apart and two ranges', () => {
    const two = [{ from: '09:00', to: '13:00' }, { from: '15:00', to: '18:30' }]
    expect(hoursSummary(week({ mon: two, wed: two, fri: two }))).toBe('Lun, mié y vie · 9:00 a 13:00 y 15:00 a 18:30')
  })
  it('a single day', () => {
    expect(hoursSummary(week({ sat: r('10:00', '12:00') }))).toBe('Sáb · 10:00 a 12:00')
  })
  it('different hours on different days: only the days', () => {
    expect(hoursSummary(week({ mon: r('09:00', '18:00'), tue: r('10:00', '12:00') }))).toBe('Lun y mar')
  })
  it('no hours yet: the built words', () => {
    expect(hoursSummary(null)).toBe(W.noHoursYet)
    expect(hoursSummary(week({}))).toBe(W.noHoursYet)
  })
})

const row = (id: string, status: Row['status'], shown: number | null): Row => ({
  id, status, asesorUid: null, price: null, operationType: null, propertyType: null, rentalDurationType: null,
  district: null, urbanizacion: null, photoKey: null, boosted: false, aTuCargo: true,
  numbers: shown === null ? null : { from: '2026-11-17', to: '2026-12-16', totals: { shown, seen: 1, saved: 0, whatsapp: 0 }, previous: null },
})

describe('topRows', () => {
  it('his available listings, most shown first, three at most', () => {
    const rows = [row('a', 'active', 10), row('b', 'active', 410), row('c', 'deactivated', 999), row('d', 'active', null), row('e', 'active', 190), row('f', 'active', 260)]
    expect(topRows(rows).map((x) => x.id)).toEqual(['b', 'f', 'e'])
  })
  it('a listing without numbers yet still shows, after those with numbers', () => {
    expect(topRows([row('d', 'active', null), row('a', 'active', 0)]).map((x) => x.id)).toEqual(['a', 'd'])
  })
})

describe('the built Visitas words', () => {
  it('the same as Visitas says them', async () => {
    const { COPY } = await import('@/app/features/visitas/visitasWords')
    expect(W.hoursTitle).toBe(COPY.hoursTitle)
    expect(W.noHoursYet).toBe(COPY.noHoursYet)
  })
})
