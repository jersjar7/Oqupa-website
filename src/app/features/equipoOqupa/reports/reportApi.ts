/**
 * PUB-35 — Reportes y retiros talks to TEAM-06's two callables only
 * (oqupa/functions lib/report-cases.js, platform spec 17 §15): getReportCase
 * and decideReportCase. Both check the Moderar area on the server and log
 * every look and every decision before answering; a refusal carries no case
 * data. The queue itself is listOpsQueue({area: 'moderation'}), whose rows
 * the server describes (`report`, below). Nothing here ever names who reported.
 */
import { callOps } from '../opsApi'

/** One email as the server sends it: its subject, paragraphs and button. */
export interface ServerMessage { subject: string; paragraphs: string[]; button: string | null }

export interface ReportCase {
  caseId: string
  kind: 'report' | 'takedown' | string
  version: number
  state: 'open' | 'closed' | string
  round: number
  openedAt: number | null
  dueAt: number | null
  holder: { email: string; mine: boolean } | null
  outcome: 'kept' | 'hidden' | 'restored' | 'void' | string | null
  restored: boolean
  /**
   * RE-01: open again because the publisher corrected the removed listing
   * (platform spec 17 §15.10); null otherwise. `edits`: how many times since.
   */
  rereview?: { at: number | null; edits: number } | null
  /** RE-01: the token of the corrected listing as shown; sent back with the decision. */
  reviewToken?: string
  listing: {
    id: string
    exists: boolean
    url?: string
    label?: string
    district?: string | null
    price?: string | null
    status?: string | null
    statusWord?: string | null
    held?: boolean
    heldReason?: string | null
    /** RE-01, a re-review only: what she corrected — Moderar cannot open a held listing. */
    review?: { description: string | null; photoKeys: string[]; contactNotes?: string | null; photoUrls?: string[] }
  }
  reports: {
    total: number; accounts: number; guests: number; repeats: number
    byReason: Record<string, number>; first: number | null; last: number | null; truncated: boolean
  }
  ownCase: boolean
  /** What the screen may offer now (the server decides). */
  decisions: ('kept' | 'hidden' | 'restore')[]
  reasons: string[]
  /** Each decision's emails, built by the same functions that send them (PUB-35). */
  messages?: {
    kept: { publisher: null; reporters: ServerMessage } | null
    hidden: { publisherByReason: Record<string, ServerMessage>; reporters: ServerMessage } | null
    restore: { publisher: ServerMessage | null; reporters: null; otherHold: boolean } | null
  }
  history: { round: number | null; outcome: string | null; at: number | null }[]
  /**
   * LST-10b: the owner's written authorisation, when the publisher sent it for this round (a takedown only).
   * Only that it came — the file is opened with getOwnerAuthorisationFile, which logs every opening.
   */
  authorisation?: { sentAt: number | null; name: string; contentType: string; size: number } | null
}

export type DecideOutcome = {
  status: 'kept' | 'hidden' | 'restored' | 'void' | 'stale' | 'closed' | 'not-holder' | 'not-restorable' | 'wrong-decision'
  caseId?: string
  version?: number
  mailQueued?: number
}

// The decision's own refusals are worded by the server for the moderator
// («No puedes decidir sobre un anuncio tuyo…», «Elige el motivo…»).
const DECISION_WORDS = ['invalid-argument', 'failed-precondition'] as const

export const reportApi = {
  /** The case, logged on the server as a look («view»). */
  get: (caseId: string) => callOps<ReportCase>('getReportCase', { caseId }),
  /** One decision, on the version the moderator saw. */
  /** `reviewToken` (RE-01): on a re-review, the corrected listing she saw — the server approves only that. */
  decide: (caseId: string, version: number, decision: 'kept' | 'hidden' | 'restore', reason?: string, reviewToken?: string) =>
    callOps<DecideOutcome>('decideReportCase', {
      caseId, version, decision, ...(reason ? { reason } : {}), ...(reviewToken ? { reviewToken } : {}),
    }, DECISION_WORDS),
}
