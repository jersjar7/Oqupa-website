// DISC-10 — the website's Libro de Reclamaciones (platform spec 14).
//
// The form's state, its checks, the sheet sent to `fileReclamo`, and the copy
// the person prints after filing. The server (oqupa/functions/lib/libro.js,
// TEAM-05) is the authority: these checks only mirror its minimum (DS
// 011-2011-PCM art. 5 — name, document, address OR e-mail, detail) so the
// person sees a mistake before sending; anything it still refuses comes back
// with a Spanish message and the field to mark.
//
// The legally required wording is copied verbatim from the server
// (`NOTICES`, `DEFINITIONS` in lib/libro.js; the copy's labels and section
// titles in lib/libro-copy.js). A test pins each string.

/** The public page; linked from the footer and Ayuda. */
export const LIBRO_PATH = '/libro-de-reclamaciones'
/** config/capabilities switch (lib/libro.js LIBRO_CAPABILITY): off = not available. */
export const LIBRO_SWITCH = 'libroReclamaciones'

// ---------------------------------------------------------------------------
// Wording from the server — keep identical
// ---------------------------------------------------------------------------

/** Anexo I's two notices, verbatim (lib/libro.js NOTICES). */
export const NOTICES = [
  'La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI.',
  'El proveedor debe dar respuesta al reclamo o queja en un plazo no mayor a quince (15) días hábiles, el cual es improrrogable.',
] as const

/** Anexo I's definitions, verbatim (lib/libro.js DEFINITIONS). */
export const DEFINITIONS = {
  reclamo: 'Disconformidad relacionada a los productos o servicios.',
  queja: 'Disconformidad no relacionada a los productos o servicios; o, malestar o descontento respecto a la atención al público.',
} as const

/** lib/libro-copy.js DOCUMENT_LABELS. */
export const DOCUMENT_LABELS = {
  DNI: 'DNI',
  CE: 'Carné de extranjería',
  PASAPORTE: 'Pasaporte',
  OTRO: 'Otro documento',
} as const
export type DocumentType = keyof typeof DOCUMENT_LABELS

/** The provider's header defaults (lib/libro.js PROVIDER_DEFAULTS, lib/mail-layout.js POSTAL_ADDRESS). */
export const PROVIDER_DEFAULTS = {
  legalName: 'Oqupa LLC',
  ruc: null as string | null,
  address: '4915 NE 57th Court, Vancouver, WA 98661, Estados Unidos',
  code: null as string | null,
}
export const PROVIDER_EMAIL = 'reclamos@oqupa.com'
/** lib/libro-copy.js RUC_PENDING: an empty RUC reads "En trámite". */
export const RUC_PENDING = 'En trámite'
export const NOT_GIVEN = 'No indicado'

/** The `fileReclamo` door's own "something failed" line (functions/index.js). */
export const INTERNAL_ERROR = 'No pudimos registrar tu reclamo. Vuelve a intentarlo o escríbenos a reclamos@oqupa.com.'
/** lib/libro.js REFUSALS.not_available. */
export const NOT_AVAILABLE = 'El Libro de Reclamaciones no está disponible en este momento. Escríbenos a reclamos@oqupa.com.'

export const SECTION_TITLES = {
  provider: 'Proveedor',
  consumer: '1. Identificación del consumidor reclamante',
  item: '2. Identificación del bien contratado',
  claim: '3. Detalle de la reclamación y pedido del consumidor',
  answer: '4. Observaciones y acciones adoptadas por el proveedor',
} as const

const REPLY_BY_LABELS = {
  email: 'Por correo electrónico',
  letter: 'Por carta a tu domicilio',
  both: 'Por carta y por correo electrónico',
} as const

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

/** "¿Sobre qué?" — what Oqupa sells or does; each is a service. */
export const TOPICS = ['Destacado', 'Oqupa Negocio', 'Asistente', 'Publicación', 'Otro'] as const

export type ClaimType = 'reclamo' | 'queja'
export type Currency = 'PEN' | 'USD'

export interface LibroForm {
  type: ClaimType
  name: string
  documentType: DocumentType
  documentNumber: string
  email: string
  /** "Prefiero dar mi domicilio" opens the address. */
  showAddress: boolean
  address: string
  phone: string
  isMinor: boolean
  guardianName: string
  guardianPhone: string
  guardianEmail: string
  topic: string | null
  amount: string
  currency: Currency
  detail: string
  request: string
}

export const EMPTY_FORM: LibroForm = {
  type: 'reclamo',
  name: '',
  documentType: 'DNI',
  documentNumber: '',
  email: '',
  showAddress: false,
  address: '',
  phone: '',
  isMinor: false,
  guardianName: '',
  guardianPhone: '',
  guardianEmail: '',
  topic: null,
  amount: '',
  currency: 'PEN',
  detail: '',
  request: '',
}

/** The form's own field names, the ones an error can sit on. */
export type FormField =
  | 'name' | 'documentNumber' | 'documentType' | 'email' | 'address' | 'phone'
  | 'guardianName' | 'guardianEmail' | 'amount' | 'detail' | 'request' | 'type' | 'topic'

export type FormErrors = Partial<Record<FormField, string>>

// The server's own words (lib/libro.js MESSAGES) so the two never read differently.
const M = {
  name: 'Escribe tu nombre completo.',
  documentNumber: 'Escribe el número de tu documento.',
  dni: 'El DNI tiene 8 números.',
  contact: 'Escribe tu domicilio o tu correo electrónico.',
  emailFormat: 'Revisa tu correo electrónico.',
  guardianEmail: 'Revisa el correo de tu padre, madre o apoderado.',
  amount: 'Revisa el monto.',
  detail: 'Cuéntanos qué pasó.',
  tooLong: 'Este texto es muy largo.',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DNI_RE = /^\d{8}$/
const OTHER_DOC_RE = /^[A-Za-z0-9-]{5,20}$/
// lib/libro.js LIMITS
export const LIMITS = { name: 200, address: 300, documentNumber: 20, phone: 30, email: 254, detail: 5000, request: 2000 }

const t = (s: string) => s.replace(/\s+/g, ' ').trim()
const long = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()

/** Parses "1,234.50" or "29,90" into a number; '' → null; nonsense → NaN. */
export function parseAmount(raw: string): number | null {
  const s = raw.replace(/\s/g, '')
  if (!s) return null
  // A comma followed by exactly two digits at the end is a decimal comma.
  const normalised = /,\d{1,2}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return Number.NaN
  return Number(normalised)
}

/** The same minimum the server checks, so mistakes show before sending. */
export function validateForm(f: LibroForm): FormErrors {
  const e: FormErrors = {}
  const name = t(f.name)
  if (!name) e.name = M.name
  else if (name.length > LIMITS.name) e.name = M.tooLong

  const doc = f.documentNumber.replace(/\s/g, '')
  if (!doc) e.documentNumber = M.documentNumber
  else if (f.documentType === 'DNI' ? !DNI_RE.test(doc) : !OTHER_DOC_RE.test(doc)) {
    e.documentNumber = f.documentType === 'DNI' ? M.dni : M.documentNumber
  }

  const email = t(f.email)
  const address = f.showAddress ? t(f.address) : ''
  if (email && !EMAIL_RE.test(email)) e.email = M.emailFormat
  if (!email && !address) {
    // The error sits where the person can act: the address once it is open.
    if (f.showAddress) e.address = M.contact
    else e.email = M.contact
  }
  if (address.length > LIMITS.address) e.address = M.tooLong
  if (t(f.phone).length > LIMITS.phone) e.phone = M.tooLong

  if (f.isMinor) {
    const ge = t(f.guardianEmail)
    if (ge && !EMAIL_RE.test(ge)) e.guardianEmail = M.guardianEmail
    if (t(f.guardianName).length > LIMITS.name) e.guardianName = M.tooLong
  }

  const amount = parseAmount(f.amount)
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1e8)) e.amount = M.amount

  const detail = long(f.detail)
  if (!detail) e.detail = M.detail
  else if (detail.length > LIMITS.detail) e.detail = M.tooLong
  if (long(f.request).length > LIMITS.request) e.request = M.tooLong
  return e
}

/** The sheet `fileReclamo` takes (platform spec 14 §2). Call after validateForm passed. */
export function toHoja(f: LibroForm) {
  const amount = parseAmount(f.amount)
  const hasAmount = amount !== null && Number.isFinite(amount)
  return {
    type: f.type,
    consumer: {
      name: t(f.name),
      documentType: f.documentType,
      documentNumber: f.documentNumber.replace(/\s/g, ''),
      address: f.showAddress ? t(f.address) : '',
      email: t(f.email),
      phone: t(f.phone),
      isMinor: f.isMinor,
      ...(f.isMinor
        ? { guardian: { name: t(f.guardianName), phone: t(f.guardianPhone), email: t(f.guardianEmail), address: '' } }
        : {}),
    },
    item: {
      kind: f.topic ? 'servicio' : null,
      description: f.topic ?? '',
      amount: hasAmount ? amount : null,
      currency: hasAmount ? f.currency : null,
    },
    detail: long(f.detail),
    request: long(f.request),
  }
}
export type Hoja = ReturnType<typeof toHoja>

/** A server field key (spec 14 §2) → the form field that shows its error. */
export function formFieldFor(serverField: string | undefined): FormField | null {
  switch (serverField) {
    case 'consumer.name': return 'name'
    case 'consumer.documentType': return 'documentType'
    case 'consumer.documentNumber': return 'documentNumber'
    case 'consumer.email': return 'email'
    case 'consumer.address': return 'address'
    case 'consumer.phone': return 'phone'
    case 'consumer.guardian.name': return 'guardianName'
    case 'consumer.guardian.email': return 'guardianEmail'
    case 'item.amount':
    case 'item.currency': return 'amount'
    case 'item.kind':
    case 'item.description': return 'topic'
    case 'type': return 'type'
    case 'detail': return 'detail'
    case 'request': return 'request'
    // replyBy is never sent by this form; its refusals are about contact.
    case 'replyBy': return 'email'
    default: return null
  }
}

// ---------------------------------------------------------------------------
// Dates (Lima)
// ---------------------------------------------------------------------------

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** '2026-12-31' → '31 de diciembre de 2026' (lib/libro-copy.js longDate). */
export function longDate(day: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((day ?? '').trim())
  if (!m) return ''
  return `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]} de ${m[1]}`
}

/** '2026-12-08T15:06:00-05:00' → '8 de diciembre de 2026, 15:06 (hora de Lima)'. */
export function filedAtText(filedAt: string | null | undefined, filedDate?: string | null): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec((filedAt ?? '').trim())
  if (!m) return longDate(filedDate)
  return `${longDate(m[1])}, ${m[2]} (hora de Lima)`
}

/** Today in Lima as 'YYYY-MM-DD'. */
export function limaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

// ---------------------------------------------------------------------------
// The printed copy (the same rows as lib/libro-copy.js hojaSections)
// ---------------------------------------------------------------------------

export interface Provider { legalName: string; ruc: string | null; address: string; code: string | null }

export interface Receipt { number: string; filedDate: string; filedAt: string; dueDate: string }

/** `config/libro.provider` over the defaults (lib/libro.js providerHeader). */
export function providerFrom(configured: unknown): Provider {
  const p = configured && typeof configured === 'object' ? (configured as Record<string, unknown>) : {}
  const pick = <K extends keyof Provider>(k: K): Provider[K] =>
    (typeof p[k] === 'string' && (p[k] as string).trim() ? (p[k] as string).trim() : PROVIDER_DEFAULTS[k]) as Provider[K]
  return { legalName: pick('legalName'), ruc: pick('ruc'), address: pick('address'), code: pick('code') }
}

const orNot = (v: string | null | undefined) => (v ?? '').trim() || NOT_GIVEN

function amountText(amount: number | null, currency: Currency | null): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return NOT_GIVEN
  const n = amount.toFixed(2)
  if (currency === 'USD') return `US$ ${n}`
  if (currency === 'PEN') return `S/. ${n}`
  return n
}

type Row = [string, string]

/** The Hoja as labelled rows by Anexo I section, as filed. */
export function copySections(hoja: Hoja, receipt: Receipt, provider: Provider) {
  const c = hoja.consumer
  const consumer: Row[] = [
    ['Nombre', orNot(c.name)],
    ['Documento', `${DOCUMENT_LABELS[c.documentType as DocumentType] ?? 'Documento'} ${c.documentNumber}`.trim()],
    ['Domicilio', orNot(c.address)],
    ['Teléfono', orNot(c.phone)],
    ['Correo electrónico', orNot(c.email)],
    ['Menor de edad', c.isMinor ? 'Sí' : 'No'],
  ]
  if (c.isMinor && 'guardian' in c && c.guardian) {
    const g = c.guardian
    consumer.push(
      ['Padre, madre o apoderado', orNot(g.name)],
      ['Su domicilio', orNot(g.address)],
      ['Su teléfono', orNot(g.phone)],
      ['Su correo electrónico', orNot(g.email)],
    )
  }
  const replyBy = c.email ? 'email' : 'letter'
  return {
    header: [
      ['Fecha y hora', filedAtText(receipt.filedAt, receipt.filedDate)],
      ['Plazo máximo de respuesta', `${longDate(receipt.dueDate)} (15 días hábiles)`],
    ] as Row[],
    provider: [
      ['Razón social', provider.legalName],
      ['RUC', provider.ruc || RUC_PENDING],
      ['Domicilio', provider.address || NOT_GIVEN],
      ...(provider.code ? ([['Código de identificación', provider.code]] as Row[]) : []),
      ['Correo electrónico', PROVIDER_EMAIL],
    ] as Row[],
    consumer,
    item: [
      ['Producto o servicio', hoja.item.kind === 'servicio' ? 'Servicio' : NOT_GIVEN],
      ['Monto reclamado', amountText(hoja.item.amount, hoja.item.currency as Currency | null)],
      ['Descripción', orNot(hoja.item.description)],
    ] as Row[],
    claim: [
      ['Tipo', hoja.type === 'queja' ? 'Queja' : 'Reclamo'],
      ['Detalle', orNot(hoja.detail)],
      ['Pedido', orNot(hoja.request)],
      ['Medio de respuesta', REPLY_BY_LABELS[replyBy]],
    ] as Row[],
    answer: [
      ['Observaciones y acciones adoptadas', 'Pendiente: aún no hemos respondido esta hoja.'],
      ['Fecha de comunicación de la respuesta', 'Pendiente'],
    ] as Row[],
  }
}
