/**
 * PUB-35 — the words of Reportes y retiros and the small pure rules behind
 * them. The server (TEAM-06, spec 17 §15) sends reason CODES only — never a
 * reporter's words — and this file names them for the team.
 */
import type { OpsRow } from '../opsApi'
import type { DecideOutcome } from './reportApi'

/** The server's reason codes (lib/report-cases.js REASON_LINES), named for the team. */
export const REASON_LABELS: Record<string, string> = {
  incorrect_info: 'Información incorrecta',
  inappropriate_photos: 'Fotos inapropiadas',
  spam: 'Spam o publicidad',
  not_available: 'La propiedad no existe',
  misleading_price: 'Precio engañoso',
  not_authorised: 'Sin autorización del dueño',
  other: 'Otro',
}

export function reasonLabel(code: string | null | undefined): string {
  return (code && Object.prototype.hasOwnProperty.call(REASON_LABELS, code) && REASON_LABELS[code]) || 'Otro'
}

export const reportQueueHref = '/app/equipo-oqupa/reportes'
export const reportCaseHref = (caseId: string) => `${reportQueueHref}/${encodeURIComponent(caseId)}`

export type ReportTab = 'review' | 'owner' | 'reopened'

/**
 * Owner takedowns («Es mi propiedad», kind `takedown`) wait in their own tab;
 * a report case in its second round or later (reported again after a
 * decision) is «Reabierto»; everything else is Por revisar.
 */
export function tabOf(row: Pick<OpsRow, 'kind' | 'report'>): ReportTab {
  if (row.kind === 'takedown') return 'owner'
  if ((row.report?.round ?? 1) > 1) return 'reopened'
  return 'review'
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** «3 reportes · 2 con cuenta · 1 sin cuenta». Never who. */
export function reportsLine(r: { total: number; accounts: number; guests: number; more?: boolean }): string {
  const head = r.more ? `Más de ${r.total} reportes` : plural(r.total, 'reporte', 'reportes')
  if (r.guests === 0 && r.accounts === r.total && !r.more) return head
  const parts = [head]
  if (r.accounts > 0) parts.push(`${r.accounts} con cuenta`)
  if (r.guests > 0) parts.push(`${r.guests} sin cuenta`)
  return parts.join(' · ')
}

/** The case's title: its most-reported reason; an owner takedown is «Esta es mi propiedad». */
export function topReasonTitle(kind: string, byReason: Record<string, number>): string {
  if (kind === 'takedown') return 'Esta es mi propiedad'
  const top = Object.entries(byReason).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  return top ? reasonLabel(top[0]) : 'Reporte'
}

/** The reason most reported, to start the picker on (the team can change it). */
export function topReason(byReason: Record<string, number>, reasons: string[]): string {
  const top = Object.entries(byReason).filter(([c]) => reasons.includes(c)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  return top ? top[0] : (reasons.includes('other') ? 'other' : reasons[0] ?? 'other')
}

// Firestore's id rules plus the server's: never `__x__`, never a path.
const LISTING_ID = /^(?!__.*__$)[A-Za-z0-9_-]{1,128}$/

/**
 * A listing's code, or its link (…/property/{code}), → its report case. The
 * server checks the area again and logs the look; a listing never reported
 * simply has no case.
 */
export function caseIdFromListing(input: string): string | null {
  const text = input.trim()
  const m = /\/property\/([^/?#\s]+)/.exec(text)
  const id = m?.[1] ?? text
  return LISTING_ID.test(id) ? `report_${id}` : null
}

export function outcomeLine(out: DecideOutcome, opts: { otherHold?: boolean; rereview?: boolean } = {}): { kind: 'done' | 'error'; message: string } {
  const mailed = (out.mailQueued ?? 0) > 0
  // RE-01: a re-review's two decisions.
  if (opts.rereview && out.status === 'restored') {
    if (opts.otherHold) return { kind: 'done', message: 'Aprobaste la corrección. Otro caso aún la retiene.' }
    return { kind: 'done', message: mailed ? 'Aprobaste la corrección. Vuelve a mostrarse y avisamos a quien la publicó.' : 'Aprobaste la corrección. Vuelve a mostrarse.' }
  }
  if (opts.rereview && out.status === 'hidden') {
    return { kind: 'done', message: mailed ? 'Sigue retirada. Avisamos a quien la publicó con el motivo.' : 'Sigue retirada. Nadie tenía un correo verificado para avisarle.' }
  }
  switch (out.status) {
    case 'wrong-decision':
      return { kind: 'error', message: 'Esta publicación fue corregida: apruébala o mantenla retirada.' }
    case 'hidden':
      return { kind: 'done', message: mailed ? 'Retiraste la publicación y avisamos por correo.' : 'Retiraste la publicación. Nadie tenía un correo verificado para avisarle.' }
    case 'kept':
      return { kind: 'done', message: 'Cerraste el caso. La publicación sigue en Oqupa.' }
    case 'restored':
      if (opts.otherHold) return { kind: 'done', message: 'Quitaste este retiro. Otro caso aún la retiene.' }
      return { kind: 'done', message: mailed ? 'Quitaste el retiro. Avisamos a quien la publicó.' : 'Quitaste el retiro.' }
    case 'void':
      return { kind: 'done', message: 'Quien la publicó la borró. Cerramos el caso sin cambios.' }
    case 'stale':
      return { kind: 'error', message: 'El caso cambió mientras lo mirabas. Lo recargamos: revisa y vuelve a decidir.' }
    case 'not-holder':
      return { kind: 'error', message: 'Ya no tienes este caso. Tómalo para decidir.' }
    case 'closed':
      return { kind: 'error', message: 'Este caso ya se cerró.' }
    case 'not-restorable':
      return { kind: 'error', message: 'Este retiro ya se quitó.' }
  }
}
