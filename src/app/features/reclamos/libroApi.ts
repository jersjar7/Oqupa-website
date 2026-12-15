/**
 * PUB-05 — the team's bandeja for the Libro de Reclamaciones talks to the
 * server only through these calls (oqupa/functions lib/libro-team.js and
 * lib/libro-refund.js). The Hojas are server-only in the rules: there is no
 * client read at all, so every look is checked against the Reclamos area on
 * the server and logged there. The guard on this page only keeps the tab out
 * of the way; it is not the lock.
 *
 * Firebase is imported lazily so a test (or a page that never calls) does not
 * load the SDK.
 */

export type HojaView = 'open' | 'answered' | 'all'

export interface CaseInfo {
  caseId: string
  version: number
  holder: { email: string; mine: boolean } | null
  closed?: boolean
}

export interface HojaRow {
  number: string
  type: 'reclamo' | 'queja' | null
  handledAs: 'reclamo' | 'queja' | null
  name: string
  about: string | null
  amount: number | null
  currency: string | null
  filedDate: string
  filedAtMs: number | null
  dueDate: string
  daysLeft: number | null
  status: 'open' | 'answered'
  answerDate: string | null
  onTime: boolean | null
  replyBy: 'email' | 'letter' | 'both' | null
  burst: boolean
  refunded: boolean
  case?: CaseInfo | null
}

export interface HojaList {
  status: 'ok'
  view: HojaView
  counts: { open: number; answered: number; all: number }
  rows: HojaRow[]
  truncated: boolean
  opsOn: boolean
}

export interface HojaRefund {
  paymentId: string | null
  amount: number | null
  currency: string | null
  refundedAtMs: number | null
  reason: string | null
  payerEmailMatchesHoja: boolean | null
}

export interface HojaDetail {
  number: string
  filedAtMs: number | null
  filedAtLima: string | null
  filedDate: string
  dueDate: string
  businessDays: number
  daysLeft: number | null
  retainUntilMs: number | null
  consumer: {
    name: string | null
    documentType: string | null
    documentNumber: string | null
    address: string | null
    phone: string | null
    email: string | null
    isMinor: boolean
  }
  item: { kind?: string; amount?: number; currency?: string; description?: string } | null
  type: 'reclamo' | 'queja' | null
  handledAs: 'reclamo' | 'queja' | null
  detail: string | null
  request: string | null
  replyBy: 'email' | 'letter' | 'both' | null
  status: 'open' | 'answered'
  answer: {
    text: string | null
    answerDate: string | null
    onTime: boolean
    channel: string | null
    answeredAtMs: number | null
    communicatedAtMs: number | null
    backdated: boolean
  } | null
  refunds: HojaRefund[]
  via: string | null
  burst: boolean
  version: number
}

export interface PaymentCandidate {
  paymentId: string
  amount: number | null
  currency: string | null
  status: string | null
  createdAtMs: number | null
  completedAtMs: number | null
  description: string | null
  listingId: string | null
  refundedBy: string | null
  libroHoja: string | null
  partiallyRefunded: boolean
}

export interface HojaSection {
  key: 'provider' | 'consumer' | 'item' | 'claim' | 'answer'
  title: string
  rows: [string, string][]
}

export interface HojaOpen {
  status: 'ok'
  hoja: HojaDetail
  header: [string, string][]
  sections: HojaSection[]
  payerFound: boolean | null
  payments: PaymentCandidate[]
  case: CaseInfo | null
  opsOn: boolean
}

export type Refused = { status: 'refused'; refusal: { code: string; message: string; field?: string } }
export type AnswerResult = { status: 'answered'; number: string; answerDate: string; onTime: boolean } | Refused
export type RefundResult = { status: 'refunded'; number: string; paymentId: string; amount: number | null; currency: string | null } | Refused
export type ExportResult =
  | { status: 'ok'; count: number; numbers: string[]; filename: string; pdfBase64: string }
  | { status: 'empty'; count: 0 }
  | Refused
export type TakeResult = { status: 'taken' | 'already-yours' | 'held' | 'stale' | 'closed'; caseId: string; holder?: string; version?: number }

/** A refusal or failure, in Spanish, safe to show. */
export class LibroError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

const FALLBACK: Record<string, string> = {
  'permission-denied': 'No tienes acceso al Libro de Reclamaciones.',
  'failed-precondition': 'El Libro de Reclamaciones aún no está activo.',
  unauthenticated: 'Inicia sesión otra vez.',
  'not-found': 'No encontramos esa hoja.',
  unavailable: 'No pudimos abrir el libro. Intenta de nuevo.',
}
const GENERIC = 'No pudimos completar el pedido. Revisa tu conexión e intenta de nuevo.'

/** The short code of a Firebase callable error ('functions/permission-denied' → 'permission-denied'). */
export function errorCode(err: unknown): string {
  const raw = (err as { code?: unknown } | null)?.code
  return typeof raw === 'string' ? raw.replace(/^functions\//, '') : 'internal'
}

/** What to say for a failed call: the server's Spanish words when it gave them, else ours. */
export function errorMessage(err: unknown): string {
  const code = errorCode(err)
  if (FALLBACK[code]) return FALLBACK[code]
  const msg = (err as { message?: unknown } | null)?.message
  // Only the server's own Spanish sentences; never an SDK's English.
  if (code === 'invalid-argument' && typeof msg === 'string' && /[áéíóúñ¿]|^No |^Revisa/.test(msg)) return msg
  return GENERIC
}

async function call<T>(name: string, data: Record<string, unknown>): Promise<T> {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
  try {
    const res = await httpsCallable<Record<string, unknown>, T>(functions, name)(data)
    return res.data
  } catch (err) {
    throw new LibroError(errorCode(err), errorMessage(err))
  }
}

export const libroApi = {
  list: (view: HojaView) => call<HojaList>('listLibroHojas', { view }),
  open: (number: string) => call<HojaOpen>('getLibroHoja', { number }),
  answer: (input: { number: string; text: string; version: number; handledAs?: 'reclamo'; communicatedAtMs?: number }) =>
    call<AnswerResult>('answerLibroHoja', input),
  exportOne: (number: string) => call<ExportResult>('exportLibroHojas', { number }),
  exportPeriod: (from: string, to: string) => call<ExportResult>('exportLibroHojas', { from, to }),
  refund: (input: { number: string; paymentId: string; reason: string }) => call<RefundResult>('refundFromHoja', input),
  take: (caseId: string, opts: { takeOver?: boolean; version?: number } = {}) =>
    call<TakeResult>('takeOpsCase', { caseId, ...opts }),
}

/** Saves a base64 PDF the server made as a file on this computer. */
export function downloadPdf(filename: string, base64: string): void {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
