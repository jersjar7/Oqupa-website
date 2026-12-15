// DISC-10 — the Libro form's checks, the sheet it sends and the printed copy.
// The wording must equal the server's (oqupa/functions/lib/libro.js NOTICES,
// DEFINITIONS; lib/libro-copy.js), so each legal string is pinned here.
import { describe, it, expect } from 'vitest'
import {
  DEFINITIONS, EMPTY_FORM, NOTICES, PROVIDER_DEFAULTS, copySections, filedAtText, formFieldFor, limaToday, longDate,
  parseAmount, providerFrom, toHoja, validateForm, type LibroForm,
} from '../libroModel'

const ok: LibroForm = {
  ...EMPTY_FORM,
  name: 'Prueba Libro Web',
  documentNumber: '12345678',
  email: 'prueba@example.com',
  detail: 'Pagué y no apareció destacada.',
}

describe('the legally required wording (verbatim from the server)', () => {
  it('prints Anexo I\'s two notices', () => {
    expect(NOTICES).toEqual([
      'La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI.',
      'El proveedor debe dar respuesta al reclamo o queja en un plazo no mayor a quince (15) días hábiles, el cual es improrrogable.',
    ])
  })
  it('defines reclamo and queja', () => {
    expect(DEFINITIONS.reclamo).toBe('Disconformidad relacionada a los productos o servicios.')
    expect(DEFINITIONS.queja).toBe('Disconformidad no relacionada a los productos o servicios; o, malestar o descontento respecto a la atención al público.')
  })
  it('names the provider as the server does', () => {
    expect(PROVIDER_DEFAULTS).toEqual({
      legalName: 'Oqupa LLC', ruc: null, address: '4915 NE 57th Court, Vancouver, WA 98661, Estados Unidos', code: null,
    })
    expect(providerFrom({ ruc: ' 20612345678 ', legalName: '' })).toEqual({ ...PROVIDER_DEFAULTS, ruc: '20612345678' })
  })
})

describe('validateForm — only the law\'s minimum is required', () => {
  it('passes name, DNI, e-mail and detail alone', () => {
    expect(validateForm(ok)).toEqual({})
  })
  it('asks for each part of the minimum', () => {
    const e = validateForm(EMPTY_FORM)
    expect(e.name).toBe('Escribe tu nombre completo.')
    expect(e.documentNumber).toBe('Escribe el número de tu documento.')
    expect(e.email).toBe('Escribe tu domicilio o tu correo electrónico.')
    expect(e.detail).toBe('Cuéntanos qué pasó.')
    expect(e.phone).toBeUndefined()
    expect(e.request).toBeUndefined()
  })
  it('a DNI has 8 numbers; other documents 5–20 letters and digits', () => {
    expect(validateForm({ ...ok, documentNumber: '1234567' }).documentNumber).toBe('El DNI tiene 8 números.')
    expect(validateForm({ ...ok, documentType: 'CE', documentNumber: 'AB-123' }).documentNumber).toBeUndefined()
    expect(validateForm({ ...ok, documentType: 'PASAPORTE', documentNumber: 'A1' }).documentNumber).toBe('Escribe el número de tu documento.')
  })
  it('an address instead of an e-mail is enough', () => {
    expect(validateForm({ ...ok, email: '', showAddress: true, address: 'Av. Grau 123, Piura' })).toEqual({})
    expect(validateForm({ ...ok, email: '', showAddress: true }).address).toBe('Escribe tu domicilio o tu correo electrónico.')
  })
  it('a typed e-mail must look like one', () => {
    expect(validateForm({ ...ok, email: 'prueba@' }).email).toBe('Revisa tu correo electrónico.')
  })
  it('a minor needs nothing about the parent, but a typed e-mail is checked', () => {
    expect(validateForm({ ...ok, isMinor: true })).toEqual({})
    expect(validateForm({ ...ok, isMinor: true, guardianEmail: 'x' }).guardianEmail).toBe('Revisa el correo de tu padre, madre o apoderado.')
  })
  it('reads amounts with a decimal comma or point', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('4.99')).toBe(4.99)
    expect(parseAmount('29,90')).toBe(29.9)
    expect(parseAmount('1,250')).toBe(1250)
    expect(validateForm({ ...ok, amount: 'cinco' }).amount).toBe('Revisa el monto.')
  })
})

describe('toHoja — the sheet fileReclamo takes (spec 14 §2)', () => {
  it('maps every field, the topic as a service', () => {
    const h = toHoja({
      ...ok, type: 'queja', phone: ' 999 999 999 ', topic: 'Destacado', amount: '4.99', currency: 'USD', request: 'Que me devuelvan.',
      isMinor: true, guardianName: 'Madre Prueba', guardianEmail: 'madre@example.com',
    })
    expect(h).toEqual({
      type: 'queja',
      consumer: {
        name: 'Prueba Libro Web', documentType: 'DNI', documentNumber: '12345678', address: '', email: 'prueba@example.com',
        phone: '999 999 999', isMinor: true, guardian: { name: 'Madre Prueba', phone: '', email: 'madre@example.com', address: '' },
      },
      item: { kind: 'servicio', description: 'Destacado', amount: 4.99, currency: 'USD' },
      detail: 'Pagué y no apareció destacada.',
      request: 'Que me devuelvan.',
    })
  })
  it('sends no item when nothing was chosen, and no address while it is closed', () => {
    const h = toHoja({ ...ok, address: 'escrito y luego cerrado' })
    expect(h.item).toEqual({ kind: null, description: '', amount: null, currency: null })
    expect(h.consumer.address).toBe('')
    expect('guardian' in h.consumer).toBe(false)
  })
})

describe('formFieldFor — the server\'s field marks the right input', () => {
  it.each([
    ['consumer.name', 'name'], ['consumer.documentNumber', 'documentNumber'], ['consumer.email', 'email'],
    ['consumer.address', 'address'], ['consumer.guardian.email', 'guardianEmail'], ['item.amount', 'amount'],
    ['item.currency', 'amount'], ['detail', 'detail'], ['request', 'request'], ['replyBy', 'email'],
  ])('%s → %s', (server, field) => {
    expect(formFieldFor(server)).toBe(field)
  })
  it('no field → none', () => {
    expect(formFieldFor(undefined)).toBeNull()
  })
})

describe('dates', () => {
  it('long dates and the filing time in Lima', () => {
    expect(longDate('2026-12-31')).toBe('31 de diciembre de 2026')
    expect(filedAtText('2026-12-08T15:06:00-05:00')).toBe('8 de diciembre de 2026, 15:06 (hora de Lima)')
    expect(limaToday(new Date('2026-12-15T03:00:00Z'))).toBe('2026-12-14')
  })
})

describe('copySections — the printed Hoja, as lib/libro-copy.js', () => {
  it('lists every field in Anexo I order, the unfilled ones "No indicado"', () => {
    const s = copySections(toHoja(ok), { number: '000000124-2026', filedDate: '2026-12-08', filedAt: '2026-12-08T15:06:00-05:00', dueDate: '2026-12-31' }, providerFrom(null))
    expect(s.header).toEqual([
      ['Fecha y hora', '8 de diciembre de 2026, 15:06 (hora de Lima)'],
      ['Plazo máximo de respuesta', '31 de diciembre de 2026 (15 días hábiles)'],
    ])
    expect(s.provider).toContainEqual(['RUC', 'En trámite'])
    expect(s.provider).toContainEqual(['Correo electrónico', 'reclamos@oqupa.com'])
    expect(s.consumer.map(([k]) => k)).toEqual(['Nombre', 'Documento', 'Domicilio', 'Teléfono', 'Correo electrónico', 'Menor de edad'])
    expect(s.consumer[1]).toEqual(['Documento', 'DNI 12345678'])
    expect(s.item).toEqual([['Producto o servicio', 'No indicado'], ['Monto reclamado', 'No indicado'], ['Descripción', 'No indicado']])
    expect(s.claim).toEqual([['Tipo', 'Reclamo'], ['Detalle', 'Pagué y no apareció destacada.'], ['Pedido', 'No indicado'], ['Medio de respuesta', 'Por correo electrónico']])
    expect(s.answer[0]).toEqual(['Observaciones y acciones adoptadas', 'Pendiente: aún no hemos respondido esta hoja.'])
  })
  it('an address-only Hoja is answered by letter', () => {
    const h = toHoja({ ...ok, email: '', showAddress: true, address: 'Av. Grau 123' })
    const s = copySections(h, { number: '1', filedDate: '2026-12-08', filedAt: '', dueDate: '2026-12-31' }, providerFrom(null))
    expect(s.claim[3]).toEqual(['Medio de respuesta', 'Por carta a tu domicilio'])
  })
})
