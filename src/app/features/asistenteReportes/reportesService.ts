// ASI-04 — Reportes on oqupa.com: la asistente's reports, through the same
// `runCommand` callable and envelope as Visitas (ASI-02) and the app's chat
// (AS-06 / ASI-03). Command `asistente.chat`, on himself
// (target {kind: 'user', id: <his uid>}), as his own account:
//
//   {op: 'reports'}                     → his reports, newest first, and his
//                                         morning-report hour.
//   {op: 'report', messageId, period}   → «Pedir un reporte»: today's or the
//                                         last 7 days', posted in his app chat
//                                         as her document. The same messageId
//                                         is one report (a retry).
//   {op: 'pdf', messageId}              → a short-lived link to a report's PDF.
//
// Her words are never logged here.
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { send, type Failure } from '@/app/features/contactos/contactosService'

export const LIST_ERROR = 'No pudimos cargar tus reportes. Vuelve a intentarlo.'
export const ASK_ERROR = 'No pudimos preparar el reporte. Vuelve a intentarlo.'
export const PDF_ERROR = 'No pudimos abrir el PDF. Vuelve a intentarlo.'
export const LIMIT_ERROR = 'Ya pediste 5 reportes hoy. Mañana puedes pedir más.'
export const IN_FLIGHT = 'Ya lo estamos preparando. Toca de nuevo en un momento.'

export type Period = 'today' | 'week'

export interface Report {
  id: string
  atMs: number | null
  /** Asked on oqupa.com («Pedido»), not the morning one. */
  asked: boolean
  period: Period | null
  title: string
  dateLine: string
  greeting: string
  lines: string[]
  /** The PDF's name in the app chat, «Reporte 8 – 14 dic.pdf». */
  doc: string | null
}

export interface ReportList {
  /** She is not set up yet: nothing to show, nothing to ask. */
  notSetUp: boolean
  reports: Report[]
  /** «08:00» while he gets one every morning; null when he turned it off. */
  morningTime: string | null
}

export type { Failure }

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

export function parseReport(v: unknown): Report | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const id = str(r.id)
  const title = str(r.title)
  const lines = Array.isArray(r.lines) ? r.lines.filter((l): l is string => typeof l === 'string' && l.trim() !== '') : []
  if (!id || !title || !lines.length) return null
  return {
    id,
    atMs: typeof r.atMs === 'number' && Number.isFinite(r.atMs) ? r.atMs : null,
    asked: r.asked === true,
    period: r.period === 'today' || r.period === 'week' ? r.period : null,
    title,
    dateLine: str(r.dateLine) ?? '',
    greeting: str(r.greeting) ?? '',
    lines,
    doc: str(r.doc),
  }
}

const call = (uid: string, args: object, idempotencyKey: string, fallback: string) =>
  send('asistente.chat', uid, { kind: 'user', id: uid }, args, idempotencyKey, fallback)

export async function listReports(uid: string): Promise<{ ok: true; list: ReportList } | Failure> {
  const out = await call(uid, { op: 'reports' }, newIdempotencyKey(), LIST_ERROR)
  if (!out.ok) return out
  const d = out.data
  const reports = Array.isArray(d.reports) ? d.reports.map(parseReport).filter((x): x is Report => x !== null) : []
  const pref = d.morningReport && typeof d.morningReport === 'object' ? (d.morningReport as Record<string, unknown>) : null
  const time = pref && pref.enabled === true && typeof pref.time === 'string' && /^\d{2}:\d{2}$/.test(pref.time) ? pref.time : null
  return { ok: true, list: { notSetUp: d.result === 'not_set_up', reports, morningTime: time } }
}

/** «Pedir un reporte». `messageId` stays the same across retries of one ask. */
export async function askReport(uid: string, period: Period, messageId: string): Promise<{ ok: true; report: Report } | Failure> {
  const out = await call(uid, { op: 'report', messageId, period }, newIdempotencyKey(), ASK_ERROR)
  if (!out.ok) return out
  if (out.data.result === 'limit') return { ok: false, code: 'limit', message: LIMIT_ERROR }
  // The same ask is still being made (a double tap): the same id, a moment later, gets it.
  if (out.data.result === 'in_flight') return { ok: false, code: 'in_flight', message: IN_FLIGHT }
  if (out.data.result === 'not_set_up') return { ok: false, code: 'not_set_up', message: ASK_ERROR }
  const report = parseReport(out.data.report)
  return report ? { ok: true, report } : { ok: false, code: 'error', message: ASK_ERROR }
}

export async function reportPdfUrl(uid: string, reportId: string): Promise<{ ok: true; url: string } | Failure> {
  const out = await call(uid, { op: 'pdf', messageId: reportId }, newIdempotencyKey(), PDF_ERROR)
  if (!out.ok) return out
  const url = str(out.data.url)
  return out.data.result === 'ok' && url && /^https:\/\//.test(url) ? { ok: true, url } : { ok: false, code: 'error', message: PDF_ERROR }
}

/** A message id the server accepts (8–64 of [A-Za-z0-9_-]). */
export function newAskId(): string {
  return `web-${newIdempotencyKey().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)}`
}
