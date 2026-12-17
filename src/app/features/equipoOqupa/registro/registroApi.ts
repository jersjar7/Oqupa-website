/**
 * PUB-32 — the Registro (concept M19) talks to the server through one
 * callable, getOpsRegistro (TEAM-08, oqupa/functions lib/ops-log.js; platform
 * spec 17 §12). Supervisión only: the server checks its own copy of the area
 * list, logs the reading or the export (with its row count) and only then
 * answers. Entries are written by the server alone, inside each decision; no
 * client rule lets anyone read or change `opsRegistro`.
 */
import { callOps } from '../opsApi'

export interface RegistroEntry {
  id: string
  /** Milliseconds. */
  at: number | null
  /** The verified team email of whoever decided. */
  by: string | null
  area: string | null
  kind: string | null
  caseId: string | null
  subject: { type: string; id: string } | null
  decision: string | null
  /** Coded values only (a reason code, flags, a refund's amount in cents). */
  details: Record<string, unknown>
}

export interface RegistroList {
  status: 'ok'
  from: string
  to: string
  /** More than 200 decisions in the period: the newest 200 are here. */
  truncated: boolean
  rows: RegistroEntry[]
}

export type RegistroExport =
  | { status: 'ok'; count: number; filename: string; csv: string }
  | { status: 'refused'; refusal: { code: string; message: string } }

export const registroApi = {
  list: (from: string, to: string) => callOps<RegistroList>('getOpsRegistro', { from, to }),
  /** The whole period as one CSV, or refused whole past 5,000 rows (the server's words). */
  exportCsv: (from: string, to: string) => callOps<RegistroExport>('getOpsRegistro', { from, to, format: 'csv' }),
}

/** A safe file name: the server's, kept to letters, digits, dot, dash and underscore. */
export function safeFilename(name: unknown): string {
  const s = typeof name === 'string' ? name.replace(/[^A-Za-z0-9._-]/g, '') : ''
  return /\.csv$/.test(s) && s.length > 4 ? s : 'registro-equipo.csv'
}

/** Saves the server's CSV as a file on this computer. */
export function downloadCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = safeFilename(filename)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
