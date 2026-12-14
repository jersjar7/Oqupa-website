// ASI-04 — Reportes' words, in Lima time.
import { describe, it, expect } from 'vitest'
import { dayWord, listRow, morningLine, emptyLine, greetingSentence } from '../reportesWords'
import type { Report } from '../reportesService'

// Monday 14 Dec 2026, 10:00 in Lima.
const NOW = Date.parse('2026-12-14T15:00:00Z')
const at = (iso: string) => Date.parse(iso)
const rep = (o: Partial<Report>): Report => ({
  id: 'report_2026-12-14', atMs: NOW, asked: false, period: 'today', title: 'Resumen de tu asistente', dateLine: '14 de diciembre de 2026',
  greeting: 'Buenos días, Rita. Tu resumen de hoy:', lines: ['a'], doc: null, ...o,
})

describe('reportesWords', () => {
  it('names the day as people do, in Lima — not the browser\'s zone', () => {
    expect(dayWord(at('2026-12-14T13:00:00Z'), NOW)).toBe('Hoy')
    // 23:30 Lima on Sunday is 04:30 UTC Monday: still «Ayer».
    expect(dayWord(at('2026-12-14T04:30:00Z'), NOW)).toBe('Ayer')
    expect(dayWord(at('2026-12-12T13:00:00Z'), NOW)).toBe('Sábado')
    expect(dayWord(at('2026-12-07T13:00:00Z'), NOW)).toBe('7 dic')
  })

  it('a morning report row: the day, then its date and hour', () => {
    expect(listRow(rep({ atMs: at('2026-12-14T13:00:00Z') }), NOW)).toEqual({ label: 'Hoy', sub: 'Lunes 14 dic · 8:00' })
    expect(listRow(rep({ atMs: at('2026-12-11T13:00:00Z') }), NOW)).toEqual({ label: 'Viernes', sub: '11 dic · 8:00' })
  })

  it('a report he asked for: what it is (the name he chose it by), then «Pedido» and when', () => {
    expect(listRow(rep({ asked: true, period: 'week', atMs: at('2026-12-14T16:02:00Z') }), NOW))
      .toEqual({ label: 'Reporte de la semana', sub: 'Pedido · Hoy 11:02' })
    expect(listRow(rep({ asked: true, period: 'today', atMs: at('2026-12-13T16:02:00Z') }), NOW))
      .toEqual({ label: 'Resumen de hoy', sub: 'Pedido · Ayer 11:02' })
  })

  it('his morning hour without a leading zero; none when he turned it off', () => {
    expect(morningLine('08:00')).toBe('Tu asistente te deja uno cada mañana a las 8:00.')
    expect(morningLine('10:30')).toBe('Tu asistente te deja uno cada mañana a las 10:30.')
    expect(morningLine(null)).toBe('Pídele uno a tu asistente cuando quieras.')
    expect(emptyLine('07:00')).toBe('El primero llega mañana a las 7:00. También puedes pedir uno ahora.')
  })

  it('her greeting ends as a sentence on the page', () => {
    // The week's only repeats the date: left out, as on the PDF.
    expect(greetingSentence('Tu semana, del 8 al 14 de diciembre:')).toBeNull()
    expect(greetingSentence('Buenos días, Rita. Tu resumen de hoy:')).toBe('Buenos días, Rita. Tu resumen de hoy.')
  })
})

describe('reportesService answers', () => {
  it('«in_flight» is not a failure: it says it is being made', async () => {
    const { vi } = await import('vitest')
    vi.resetModules()
    vi.doMock('@/app/features/contactos/contactosService', () => ({ send: async () => ({ ok: true, data: { status: 'ok', result: 'in_flight' } }) }))
    const { askReport, IN_FLIGHT } = await import('../reportesService')
    expect(await askReport('me', 'week', 'web-abcdefgh')).toEqual({ ok: false, code: 'in_flight', message: IN_FLIGHT })
    vi.doUnmock('@/app/features/contactos/contactosService')
  })
})
