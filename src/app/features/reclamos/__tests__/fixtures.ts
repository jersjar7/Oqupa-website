// Made-up Hojas for the PUB-05 page tests. No real person.
import type { HojaList, HojaOpen, HojaRow } from '../libroApi'

export function row(over: Partial<HojaRow> = {}): HojaRow {
  return {
    number: '000000124-2026', type: 'reclamo', handledAs: 'reclamo', name: 'Persona De Prueba Uno',
    about: 'Destacado 30 días', amount: 29.9, currency: 'PEN', filedDate: '2026-12-08', filedAtMs: 1, dueDate: '2026-12-31',
    daysLeft: 11, status: 'open', answerDate: null, onTime: null, replyBy: 'email', burst: false, refunded: false,
    case: null, ...over,
  }
}

export function list(over: Partial<HojaList> = {}): HojaList {
  return {
    status: 'ok', view: 'open', counts: { open: 3, answered: 1, all: 4 }, truncated: false, opsOn: false,
    rows: [
      row(),
      row({ number: '000000126-2026', type: 'queja', handledAs: 'queja', name: 'Hugo Prueba Dos', about: 'Escríbenos no respondió', filedDate: '2026-12-11', dueDate: '2027-01-05', daysLeft: 13 }),
      row({ number: '000000127-2026', type: 'queja', handledAs: 'queja', name: 'Lourdes Prueba Tres', about: 'Oqupa Negocio', filedDate: '2026-12-14', dueDate: '2027-01-06', daysLeft: 2 }),
    ],
    ...over,
  }
}

const SECTIONS: HojaOpen['sections'] = [
  { key: 'provider', title: 'Proveedor', rows: [['Razón social', 'Oqupa LLC'], ['RUC', 'En trámite'], ['Domicilio', 'Calle Ejemplo 1'], ['Correo electrónico', 'reclamos@oqupa.com']] },
  { key: 'consumer', title: '1. Identificación del consumidor reclamante', rows: [['Nombre', 'Persona De Prueba Uno'], ['Documento', 'DNI 00000000'], ['Domicilio', 'Calle Los Ejemplos 100, Castilla'], ['Teléfono', '+51 900 000 214'], ['Correo electrónico', 'persona.prueba@example.com'], ['Menor de edad', 'No']] },
  { key: 'item', title: '2. Identificación del bien contratado', rows: [['Producto o servicio', 'Servicio'], ['Monto reclamado', 'S/. 29.90'], ['Descripción', 'Destacado 30 días']] },
  { key: 'claim', title: '3. Detalle de la reclamación y pedido del consumidor', rows: [['Tipo', 'Reclamo'], ['Detalle', 'No apareció como destacada durante dos días.'], ['Pedido', 'Que me devuelvan lo que pagué.'], ['Medio de respuesta', 'Por correo electrónico']] },
  { key: 'answer', title: '4. Observaciones y acciones adoptadas por el proveedor', rows: [['Observaciones y acciones adoptadas', 'Pendiente: aún no hemos respondido esta hoja.'], ['Fecha de comunicación de la respuesta', 'Pendiente']] },
]

export function opened(over: Partial<HojaOpen> = {}, hojaOver: Partial<HojaOpen['hoja']> = {}): HojaOpen {
  return {
    status: 'ok',
    header: [['Fecha y hora', '8 de diciembre de 2026, 15:06 (hora de Lima)'], ['Plazo máximo de respuesta', '31 de diciembre de 2026 (15 días hábiles)']],
    sections: SECTIONS,
    payerFound: true,
    payments: [{
      paymentId: 'pay_1', amount: 29.9, currency: 'PEN', status: 'completed', createdAtMs: Date.parse('2026-12-06T15:00:00Z'),
      completedAtMs: null, description: 'Destacar publicación por 30 días', listingId: 'L1', refundedBy: null, libroHoja: null, partiallyRefunded: false,
    }],
    case: null,
    opsOn: false,
    hoja: {
      number: '000000124-2026', filedAtMs: Date.parse('2026-12-08T20:06:00Z'), filedAtLima: '2026-12-08T15:06:00-05:00',
      filedDate: '2026-12-08', dueDate: '2026-12-31', businessDays: 15, daysLeft: 11, retainUntilMs: Date.parse('2028-12-08T20:06:00Z'),
      consumer: { name: 'Persona De Prueba Uno', documentType: 'DNI', documentNumber: '00000000', address: 'Calle Los Ejemplos 100, Castilla', phone: '+51 900 000 214', email: 'persona.prueba@example.com', isMinor: false },
      item: { kind: 'servicio', amount: 29.9, currency: 'PEN', description: 'Destacado 30 días' },
      type: 'reclamo', handledAs: 'reclamo', detail: 'No apareció como destacada durante dos días.', request: 'Que me devuelvan lo que pagué.',
      replyBy: 'email', status: 'open', answer: null, refunds: [], via: 'web', burst: false, version: 1,
      ...hojaOver,
    },
    ...over,
  }
}
