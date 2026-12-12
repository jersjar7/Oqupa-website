// NEG-05, the sender's half — the words and rules of "Informe para el dueño"
// (concept board G16 w-an-ownerreport; app boards report-send, report-list).
// Statuses from the report record (platform spec 04 §4.1): opens /
// lastOpenedAt, disabledAt, availableUntil.
import { describe, it, expect } from 'vitest'
import {
  DEFAULT_INCLUDE,
  cleanOwnerName,
  SECTION_ROWS,
  createdText,
  listingLabel,
  ownerReportLink,
  previewHref,
  reportFromDoc,
  reportState,
  statusLines,
  whatsAppReportMessage,
  type SentReport,
} from '../sender'

// 2026-12-12 15:30 in Lima (UTC-5) is 20:30 UTC.
const NOW = new Date('2026-12-12T20:30:00Z')
const lima = (s: string) => new Date(`${s}-05:00`)
// Times keep "9:14 a. m." on one line with no-break spaces.
const sp = <T,>(v: T): T => JSON.parse(JSON.stringify(v).replace(/\\u00a0|\u00a0/g, ' '))

const report = (over: Partial<SentReport> = {}): SentReport => ({
  id: 'r1',
  listingId: 'l1',
  ownerName: 'Carlos Ruiz',
  enabled: true,
  disabledAt: null,
  availableUntil: lima('2027-03-01T08:40:00'),
  opens: 0,
  lastOpenedAt: null,
  createdAt: lima('2026-12-12T08:40:00'),
  senderKey: 'sk',
  version: 1,
  include: { numbers: true, daily: true, searches: true, pricePerM2: true, places: false },
  period: 30,
  ...over,
})

describe('the parts a report can include', () => {
  it('reads as the concept, places off by default', () => {
    expect(SECTION_ROWS.map((r) => r.label)).toEqual([
      'Se mostró, la abrieron, la guardaron y WhatsApp',
      'La línea por día',
      'Avisos que buscan casas así',
      'Precio por m² en la zona',
      'Desde dónde la abrieron',
    ])
    expect(DEFAULT_INCLUDE).toEqual({ numbers: true, daily: true, searches: true, pricePerM2: true, places: false })
  })
})

describe('reportFromDoc', () => {
  it('reads timestamps and keeps only what the list needs', () => {
    const ts = (d: Date) => ({ toMillis: () => d.getTime() })
    const r = reportFromDoc('abc', {
      listingId: 'l9',
      ownerName: 'Rosa Mendoza',
      enabled: false,
      disabledAt: ts(lima('2026-11-20T10:00:00')),
      availableUntil: ts(lima('2027-02-24T10:00:00')),
      opens: 2,
      lastOpenedAt: ts(lima('2026-11-27T10:00:00')),
      createdAt: ts(lima('2026-11-26T10:00:00')),
      senderKey: 'k',
      version: 3,
    })
    expect(r).toMatchObject({ id: 'abc', listingId: 'l9', ownerName: 'Rosa Mendoza', enabled: false, opens: 2, senderKey: 'k', version: 3 })
    expect(r?.disabledAt?.getTime()).toBe(lima('2026-11-20T10:00:00').getTime())
  })

  it('keeps what the report included and its period, for "Enviar de nuevo"', () => {
    const r = reportFromDoc('a', { listingId: 'l', include: { places: true, numbers: false, bogus: true }, period: 90 })
    expect(r?.include).toEqual({ numbers: false, daily: true, searches: true, pricePerM2: true, places: true })
    expect(r?.period).toBe(90)
    expect(reportFromDoc('a', { listingId: 'l', period: 12 })?.period).toBe(30)
  })

  it('a record without a listing is not a report; odd fields fall back safely', () => {
    expect(reportFromDoc('x', { ownerName: 'A' })).toBeNull()
    expect(reportFromDoc('x', null)).toBeNull()
    const r = reportFromDoc('x', { listingId: 'l', opens: 'many', enabled: 'yes', ownerName: '' })
    expect(r).toMatchObject({ opens: 0, enabled: false, ownerName: null, version: 0, createdAt: null })
  })
})

describe('reportState', () => {
  it('past its 90 days it has expired, whatever the switch says', () => {
    expect(reportState(report({ availableUntil: lima('2026-11-30T08:00:00') }), NOW)).toBe('expired')
    expect(reportState(report({ enabled: false, availableUntil: lima('2026-11-30T08:00:00') }), NOW)).toBe('expired')
  })
  it('off, opened, not yet opened', () => {
    expect(reportState(report({ enabled: false }), NOW)).toBe('off')
    expect(reportState(report({ opens: 3 }), NOW)).toBe('opened')
    expect(reportState(report(), NOW)).toBe('unopened')
  })
  it('a record with no end date is treated as expired (the server will not turn it on)', () => {
    expect(reportState(report({ availableUntil: null }), NOW)).toBe('expired')
  })
})

describe('createdText', () => {
  it('"Creado hoy 8:40 a. m." today, "Creado lun 30 nov" before', () => {
    expect(sp(createdText(report(), NOW))).toBe('Creado hoy 8:40 a. m.')
    expect(sp(createdText(report({ createdAt: lima('2026-11-30T17:05:00') }), NOW))).toBe('Creado lun 30 nov')
  })
  it('a date from another year carries the year; a missing one says nothing wrong', () => {
    expect(sp(createdText(report({ createdAt: lima('2025-12-30T10:00:00') }), NOW))).toBe('Creado mar 30 dic 2025')
    expect(sp(createdText(report({ createdAt: null }), NOW))).toBe('Creado hace un momento')
  })
})

describe('statusLines', () => {
  it('"Aún no se abre" when nobody opened it', () => {
    expect(sp(statusLines(report(), NOW))).toEqual({ main: 'Aún no se abre', tone: 'muted' })
  })
  it('one open: "Se abrió 1 vez" and the day', () => {
    expect(sp(statusLines(report({ opens: 1, lastOpenedAt: lima('2026-11-27T11:00:00') }), NOW)))
      .toEqual({ main: 'Se abrió 1 vez', sub: 'vie 27 nov', tone: 'green' })
  })
  it('several: "Se abrió 3 veces" and the last one', () => {
    expect(sp(statusLines(report({ opens: 3, lastOpenedAt: lima('2026-12-12T09:14:00') }), NOW)))
      .toEqual({ main: 'Se abrió 3 veces', sub: 'última: hoy 9:14 a. m.', tone: 'green' })
  })
  it('afternoon times read p. m.', () => {
    expect(sp(statusLines(report({ opens: 2, lastOpenedAt: lima('2026-12-12T15:02:00') }), NOW).sub)).toBe('última: hoy 3:02 p. m.')
  })
  it('"Apagado el 20 nov" when switched off', () => {
    expect(sp(statusLines(report({ enabled: false, disabledAt: lima('2026-11-20T10:00:00') }), NOW)))
      .toEqual({ main: 'Apagado el 20 nov', tone: 'muted' })
    expect(sp(statusLines(report({ enabled: false, disabledAt: null }), NOW).main)).toBe('Apagado')
  })
  it('"Venció el 30 nov" past its 90 days', () => {
    expect(sp(statusLines(report({ availableUntil: lima('2026-11-30T10:00:00') }), NOW)))
      .toEqual({ main: 'Venció el 30 nov', tone: 'muted' })
  })
})

describe('links', () => {
  it('the link is built on the site\'s own host', () => {
    expect(ownerReportLink('https://oqupa-staging.web.app', '/informe/abc')).toBe('https://oqupa-staging.web.app/informe/abc')
    expect(ownerReportLink('https://oqupa.com/', 'informe/abc')).toBe('https://oqupa.com/informe/abc')
  })
  it('the preview carries the sender key after #, so the sender\'s opens never count', () => {
    expect(previewHref('abc', 'KEY_1')).toBe('/informe/abc#KEY_1')
    expect(previewHref('abc', null)).toBe('/informe/abc')
  })
})

describe('whatsAppReportMessage', () => {
  it('greets the owner by first name, says it updates itself and that the sender sees when it is opened', () => {
    expect(whatsAppReportMessage({ ownerName: 'Carlos Ruiz', propertyType: 'casa', distrito: 'Castilla', link: 'https://oqupa.com/informe/abc' }))
      .toBe('Hola Carlos, este es el informe de tu casa en Castilla en Oqupa. Se actualiza solo y veré cuándo lo abres.\nhttps://oqupa.com/informe/abc')
  })
  it('no name, no district, other types', () => {
    expect(whatsAppReportMessage({ ownerName: null, propertyType: 'departamento', distrito: null, link: 'L' }))
      .toBe('Hola, este es el informe de tu departamento en Oqupa. Se actualiza solo y veré cuándo lo abres.\nL')
    expect(whatsAppReportMessage({ ownerName: '', propertyType: 'local', distrito: 'Piura', link: 'L' }))
      .toContain('tu local comercial en Piura')
  })
})

describe('listingLabel', () => {
  it('"Casa en Los Ejidos · US$ 185,000", rents with their suffix', () => {
    expect(listingLabel({ propertyType: 'casa', distrito: 'Los Ejidos', price: { amount: 185000, currency: 'USD' }, operationType: 'venta' }))
      .toBe('Casa en Los Ejidos · US$ 185,000')
    expect(listingLabel({ propertyType: 'departamento', distrito: 'Castilla', price: { amount: 950, currency: 'PEN' }, operationType: 'alquiler' }))
      .toBe('Departamento en Castilla · S/. 950 /mes')
  })
  it('missing parts are left out', () => {
    expect(listingLabel({ propertyType: 'terreno', distrito: '', price: null, operationType: 'venta' })).toBe('Terreno')
  })
})

describe('cleanOwnerName', () => {
  it('as the server keeps it: spaces trimmed and collapsed, control characters gone', () => {
    expect(cleanOwnerName('  Carlos   Ruiz \n')).toBe('Carlos Ruiz')
    // Capitals as the server fixes them, so the message and the list say the same name.
    expect(cleanOwnerName('CARLOS RUIZ')).toBe('Carlos Ruiz')
  })
})
