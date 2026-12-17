/**
 * PUB-36 — the data-requests screen talks to TEAM-07's two team callables
 * only (oqupa/functions lib/data-requests.js, platform spec 17 §16):
 * getDataRequestCase and decideDataRequest. Both check the Privacidad area on
 * the server and log every look and every decision before answering; a
 * refusal carries nothing. The queue itself is listOpsQueue (opsApi).
 */
import { callOps } from '../opsApi'
import type { DataDecision, DataReason, DataType } from './datosWords'

export interface DataCase {
  caseId: string
  type: DataType
  version: number
  state: 'open' | 'closed' | string
  receivedAt: number | null
  dueAt: number | null
  holder: { email: string; mine: boolean } | null
  /** What she asked to correct (correction only, open only). Never her email or phone. */
  request: { correction?: string }
  account: { uid: string; exists: boolean | null; name: string | null }
  /** The case is about the teammate herself (or an account sharing her email or phone). */
  ownCase: boolean
  decisions: DataDecision[]
  reasons: DataReason[]
  outcome: string | null
  /** The waiting copy of an access request (built when it was answered). */
  export: { createdAt: number | null; expiresAt: number | null } | null
  history: { receivedAt: number | null; outcome: string | null; closedAt: number | null }[]
}

export type DecideOutcome =
  | { status: 'answered' | 'corrected' | 'declined' | 'deleted' | 'void'; caseId: string; version: number }
  | { status: 'titular' | 'refused-by-path'; caseId: string; sentence: string; version?: number }
  | { status: 'scheduled'; caseId: string; deleteAt: number | null; version?: number }
  | { status: 'stale'; caseId: string; version: number }
  | { status: 'not-holder' | 'closed' | 'own-case'; caseId: string }

// The decision's own refusals are worded by the server in Spanish («No puedes decidir una solicitud de tu propia cuenta»…).
const DECISION_WORDS = ['invalid-argument', 'failed-precondition', 'resource-exhausted', 'unavailable'] as const

export const datosApi = {
  get: (caseId: string) => callOps<DataCase>('getDataRequestCase', { caseId }),
  decide: (caseId: string, version: number, decision: DataDecision, reason?: DataReason) =>
    callOps<DecideOutcome>('decideDataRequest', reason ? { caseId, version, decision, reason } : { caseId, version, decision }, DECISION_WORDS),
}
