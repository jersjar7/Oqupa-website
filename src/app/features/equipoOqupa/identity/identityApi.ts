/**
 * PUB-30 — the identity review talks to TEAM-03's two team callables only
 * (oqupa/functions lib/identity-review.js, platform spec 20 §7):
 * getIdentityReviewCase and decideIdentityReview. Both check the Identidad area
 * on the server and log every look and every decision; a refusal carries
 * nothing.
 *
 * NO PHOTO COMES THROUGH HERE. The case holds a link to the session in Didit's
 * own console (`diditUrl`); the reviewer opens it in her own browser, signed in
 * at Didit. Nothing of the photos is fetched, shown, stored or logged by Oqupa
 * (TEAM-03 decision; it supersedes the drawing's «transmitidas desde Didit»).
 */
import { callOps } from '../opsApi'

export type Decision = 'same' | 'unclear' | 'different'
/** The case's `outcome` once closed. */
export type CaseOutcome = 'approved' | 'retry' | 'declined' | 'vencido' | 'void'

export interface IdentityCase {
  caseId: string
  version: number
  state: 'open' | 'closed' | string
  openedAt: number | null
  dueAt: number | null
  /** After this the system deletes the photos and tells the person (3 business days). */
  autoDeleteAt: number | null
  holder: { email: string; mine: boolean } | null
  purpose: 'inmobiliaria_creator' | 'owner_takedown' | 'owner_house' | string | null
  /** The company, when the check is for one. */
  subjectLabel: string | null
  /** What the person typed (name, DNI): only to the holder of an open case. */
  typed: { fullName: string | null; dni: string | null } | null
  /** RENIEC: true the DNI exists and the name matches, false it does not, null unknown. */
  dniMatch: boolean | null
  /** The session in Didit's console; null when this environment has no link or the photos are gone. */
  diditUrl: string | null
  checkFinal: boolean
  /** True only once Didit CONFIRMED the deletion. */
  photosDeleted: boolean
  /** Didit has not confirmed a deletion yet; the server keeps trying. */
  deleteStuck: boolean
  /** A decision recorded and waiting for Didit to delete. */
  pendingDecision: Decision | 'timeout' | null
  outcome: CaseOutcome | string | null
  /** The check is about the reviewer herself: the server refuses her decision either way. */
  ownCase: boolean
}

export type DecideOutcome =
  | { status: 'decided' | 'deleting' | 'superseded' | 'stale' | 'not-holder' | 'closed' | 'already-decided' | 'not-ready' | 'not-pending'; caseId: string; version?: number; closed?: boolean }

// The own-check refusal is worded by the server for the reviewer.
const DECISION_WORDS = ['failed-precondition'] as const

export const identityApi = {
  /** The case, logged on the server as a look («view»). */
  get: (caseId: string) => callOps<IdentityCase>('getIdentityReviewCase', { caseId }),
  /** One decision, on the version the reviewer saw. */
  decide: (c: Pick<IdentityCase, 'caseId' | 'version'>, decision: Decision) =>
    callOps<DecideOutcome>('decideIdentityReview', { caseId: c.caseId, version: c.version, decision }, DECISION_WORDS),
}
