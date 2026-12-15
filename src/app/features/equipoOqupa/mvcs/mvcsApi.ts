/**
 * PUB-31 — the MVCS check talks to TEAM-04's two team callables only
 * (oqupa/functions lib/mvcs-review.js, platform spec 17 §4.2): getMvcsCase
 * and decideMvcsCase. Both check the Verificar area on the server and log
 * every look and every decision before answering; a refusal carries nothing.
 * The SERVER compares the numbers: the screen only reports what the registry
 * lists.
 */
import { callOps } from '../opsApi'

export type RecordState = 'pendiente' | 'confirmado' | 'no_figura' | 'no_vigente'
/** The case's `outcome` once closed (the engine's words take a hyphen). */
export type CaseOutcome = 'confirmado' | 'no-figura' | 'no-vigente' | 'void'

export interface MvcsCase {
  caseId: string
  version: number
  state: 'open' | 'closed' | string
  openedAt: number | null
  dueAt: number | null
  holder: { email: string; mine: boolean } | null
  /** The name on his application (what the registry is searched by). Never an email or a phone. */
  applicant: { uid: string; name: string | null; applicationStatus: string | null; accountExists: boolean | null }
  /** What he typed on «Soy asesor». Sent back with the decision. */
  typedNumber: string | null
  recordState: RecordState | null
  /** The case is about the reviewer herself: the server refuses her decision either way. */
  ownCase: boolean
  outcome: CaseOutcome | string | null
  history: { outcome: string | null; mismatch: boolean; at: number | null }[]
  registryUrl: string
}

export type MvcsDecision =
  | { decision: 'confirm'; registryNumber: string; nameMatches: true }
  | { decision: 'not_current'; registryNumber: string }
  | { decision: 'not_found' }
  | { decision: 'reopen' }

export type MvcsDecideOutcome =
  | { status: 'confirmado' | 'no_figura' | 'no_vigente'; caseId: string; version: number; mismatch: boolean; mailQueued: boolean }
  | { status: 'reopened'; caseId: string; version: number; mailQueued: false }
  | { status: 'stale'; caseId: string; version?: number }
  | { status: 'not-holder' | 'closed' | 'not-reopenable'; caseId: string }
  | { status: 'not-pending'; caseId: string; closed?: boolean }

// The decision's refusals are worded by the server for the reviewer
// («No puedes decidir el número de registro de tu propia cuenta…»,
// «Ese número ya está confirmado para otra cuenta…»).
const DECISION_WORDS = ['invalid-argument', 'failed-precondition'] as const

export const mvcsApi = {
  /** The case, logged on the server as a look («view»). */
  get: (caseId: string) => callOps<MvcsCase>('getMvcsCase', { caseId }),
  /** One decision, on the version and the typed number the reviewer saw. */
  decide: (c: Pick<MvcsCase, 'caseId' | 'version' | 'typedNumber'>, d: MvcsDecision) =>
    callOps<MvcsDecideOutcome>('decideMvcsCase', {
      caseId: c.caseId, version: c.version, ...(d.decision === 'reopen' ? {} : { typedNumber: c.typedNumber }), ...d,
    }, DECISION_WORDS),
}
