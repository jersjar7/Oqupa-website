// DISC-10 — talks to `fileReclamo` (oqupa/functions/index.js, TEAM-05) and
// reads the provider's header from `config/libro` (world-readable).
// Never throws: every outcome comes back as a value the page can show in
// Spanish. Firebase is imported lazily so tests can mock this module whole.
import { NOT_AVAILABLE, INTERNAL_ERROR, providerFrom, type Hoja, type Provider, type Receipt } from './libroModel'

export type FileResult =
  | ({ status: 'filed' } & Receipt)
  | { status: 'refused'; code: string; message: string; field?: string }

/** One id per sheet: a retry of the same sheet gets the same number back. */
export function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

/** Reads the callable's answer; anything unexpected is the internal line. */
export function readAnswer(data: unknown): FileResult {
  const d = (data ?? {}) as Record<string, unknown>
  if (d.status === 'filed' && typeof d.number === 'string') {
    return {
      status: 'filed',
      number: d.number,
      filedDate: String(d.filedDate ?? ''),
      filedAt: String(d.filedAt ?? ''),
      dueDate: String(d.dueDate ?? ''),
    }
  }
  if (d.status === 'refused' && d.refusal && typeof d.refusal === 'object') {
    const r = d.refusal as Record<string, unknown>
    const code = typeof r.code === 'string' ? r.code : 'invalid'
    const message = typeof r.message === 'string' && r.message.trim()
      ? r.message
      : code === 'not_available' ? NOT_AVAILABLE : INTERNAL_ERROR
    return { status: 'refused', code, message, ...(typeof r.field === 'string' ? { field: r.field } : {}) }
  }
  return { status: 'refused', code: 'internal', message: INTERNAL_ERROR }
}

export async function fileReclamo(hoja: Hoja, requestId: string): Promise<FileResult> {
  try {
    const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
    const call = httpsCallable(functions, 'fileReclamo')
    const res = await call({ hoja, requestId, via: 'web' })
    return readAnswer(res.data)
  } catch {
    // The server's `internal` carries this same line; a network failure too.
    return { status: 'refused', code: 'internal', message: INTERNAL_ERROR }
  }
}

export async function readProvider(): Promise<Provider> {
  try {
    const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const snap = await getDoc(doc(db, 'config', 'libro'))
    return providerFrom(snap.exists() ? (snap.data() as { provider?: unknown }).provider : null)
  } catch {
    return providerFrom(null)
  }
}
