// IA-22 (w-ia-report) — «Reportar un problema» reaches support through the same door as Escríbenos
// (sendSupportMessage: team inbox, reply to the account's address, rate-limited). The message names the connection
// and the reason; it never carries a token (the page never has one).
import { newRequestId, sendSupportMessage, type SendResult } from '@/app/features/help/supportService'
import { REPORT } from './aiConnectionsWords'

export type ReasonId = (typeof REPORT.reasons)[number]['id']

export interface ReportInput {
  /** «Claude · Sol del Norte», as the person chose it; null when it is about no connection in particular. */
  connectionLabel: string | null
  connectionId: string | null
  reason: ReasonId
  text: string
  /** One id per report: a retry of the same one is answered «sent» once. */
  requestId: string
}

export const newReportId = newRequestId

/** What the team reads: a fixed first line, the reason's own words, then what she wrote. */
export function reportMessage(i: Pick<ReportInput, 'connectionLabel' | 'connectionId' | 'reason' | 'text'>): string {
  const reason = REPORT.reasons.find((r) => r.id === i.reason)?.label ?? REPORT.reasons[3].label
  const where = i.connectionLabel ? `${i.connectionLabel}${i.connectionId ? ` (${i.connectionId})` : ''}` : REPORT.noConnection
  return `Conexión de IA — ${where}\nQué pasó: ${reason}\n\n${i.text.trim().slice(0, REPORT.max)}`
}

export function sendReport(i: ReportInput): Promise<SendResult> {
  return sendSupportMessage({ topic: 'problema', message: reportMessage(i), attachments: [], requestId: i.requestId })
}
