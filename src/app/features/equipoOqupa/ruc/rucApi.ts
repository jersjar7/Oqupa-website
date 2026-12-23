/**
 * PUB-29 — the RUC case page talks to TEAM-02's two callables only
 * (oqupa/functions lib/ruc-review.js, platform spec 18 §3): getRucCase and
 * decideRucCase. Both check the Verificar area on the server and log every
 * look and every decision before answering; a refusal carries no case data.
 */
import { callOps } from '../opsApi'
import type { AskDoc, DecideOutcome, RejectReason } from './rucWords'

export interface RucCase {
  caseId: string
  version: number
  state: 'open' | 'closed' | string
  openedAt: number | null
  dueAt: number | null
  holder: { email: string; mine: boolean } | null
  inmobiliaria: { id: string; name: string | null; status: string | null; rucState: string | null; reviewAccount: boolean }
  legal: {
    ruc: string | null
    legalName: string | null
    padron: { state: string | null; reason: string | null; estado: string | null; condicion: string | null; date: string | null } | null
    unchecked: boolean
  }
  /** Who asks — the identity RESULT only: names, flags and the account's age. Never a photo, a number or an address. */
  titular: {
    name: string | null
    recordName: string | null
    namesDiffer: boolean
    providers: string[]
    accountAgeDays: number | null
    emailVerified: boolean
    phoneVerified: boolean
    phonePeru?: boolean
  } | null
  request: { requestId: string; state: string; doc: AskDoc; docLabel: string | null; askedAt: number | null; expiresAt: number | null } | null
  document: { requestId: string; contentType: string; bytes: number; at: number | null; base64?: string | null } | null
}

export type Decision =
  | { decision: 'approve'; representative: { name: string; role: string }; checkedFullList: true; isRequester: true; basis: 'consulta_ruc' | 'document'; sunatByHand: boolean }
  | { decision: 'ask'; doc: AskDoc; docLabel?: string }
  | { decision: 'reject'; reason: RejectReason; reasonText?: string; representativeInitials?: string }
  | { decision: 'reopen' }

// The decision's own refusals are worded by the server for the reviewer
// («Escribe el nombre y el cargo…», «El titular no verificó su teléfono…»).
const DECISION_WORDS = ['invalid-argument', 'failed-precondition'] as const

export const rucApi = {
  /** The case, logged on the server as a look («view»); with the document, logged as an opening of it. */
  get: (caseId: string, withDocument = false) =>
    callOps<RucCase>('getRucCase', withDocument ? { caseId, withDocument: true } : { caseId }),
  /** One decision, on the version the reviewer saw. */
  decide: (caseId: string, version: number, d: Decision) =>
    callOps<DecideOutcome>('decideRucCase', { caseId, version, ...d }, DECISION_WORDS),
}
