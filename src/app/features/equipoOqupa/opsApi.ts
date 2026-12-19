/**
 * PUB-28 — the team home talks to the queues only through the TEAM-01
 * callables (oqupa/functions lib/ops-queues.js, platform spec 17 §6):
 * listOpsQueue, takeOpsCase, releaseOpsCase. opsCases has no client rule at
 * all, so every look is checked against the area on the server and logged
 * there before anything is returned; a refusal carries no case data.
 *
 * Firebase is imported lazily so a test (or a page that never calls) does not
 * load the SDK.
 */

export interface OpsRow {
  caseId: string
  kind: string
  subject: { type: string; id: string } | null
  openedAt: number | null
  dueAt: number | null
  businessDaysLeft: number | null
  holder: { email: string; mine: boolean } | null
  version: number
  /** TEAM-02: a document was asked for and has not arrived. */
  waiting?: boolean
  /** TEAM-02: a document arrived. */
  document?: boolean
  /**
   * Shared alert states (concept M20). The server adds them when its queue
   * knows them: TEAM-03 when Didit has not confirmed a deletion, the mail
   * pipeline when a decision e-mail bounced (with the person's name).
   */
  diditNotDeleted?: boolean
  bounced?: { name?: string | null } | null
  /**
   * PUB-29: a RUC case's row, pre-checked by machine (server ruc-review
   * queueDetails): the company, its RUC, who asks, whether her phone is a
   * verified Peruvian line, and SUNAT's padrón as read at creation. Only the
   * Verificar area ever receives it.
   */
  ruc?: RucRowDetails
  /**
   * PUB-35: a report or takedown row, described by the server (report-cases
   * queueDetails): the listing in words, the round's reports counted and their
   * reason codes most-reported first. Only the Moderar area receives it; never who.
   */
  report?: ReportRowDetails
}

export interface ReportRowDetails {
  exists: boolean
  label: string | null
  price: string | null
  /** 2 or more: reported again after a decision (Reabiertos). */
  round: number
  held: boolean
  /** RE-01: the publisher corrected the removed listing; it waits to be reviewed again. */
  rereview?: boolean
  total: number
  accounts: number
  guests: number
  reasons: string[]
  more: boolean
}

export interface RucRowDetails {
  name: string | null
  ruc: string | null
  requester: string | null
  phonePeru: boolean
  /** `ok` only for ACTIVO and HABIDO; `unchecked` when the padrón never answered. */
  check: 'ok' | 'not_ok' | 'unchecked'
  estado: string | null
  condicion: string | null
  padronDate: string | null
}

export interface OpsList {
  status: 'ok'
  area: string
  truncated: boolean
  cases: OpsRow[]
}

export type TakeOutcome =
  | { status: 'taken'; caseId: string; version: number; from?: string }
  | { status: 'already-yours'; caseId: string; version: number }
  | { status: 'held'; caseId: string; holder: string }
  | { status: 'stale'; caseId: string; holder: string; version: number }
  | { status: 'closed'; caseId: string }
  | { status: 'own-case'; caseId: string }

export type ReleaseOutcome =
  | { status: 'released'; caseId: string; version: number }
  | { status: 'not-holder' | 'closed'; caseId: string }

/** A refusal or failure, in Spanish, safe to show. `code` is the callable's. */
export class OpsError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

const MESSAGES: Record<string, string> = {
  'permission-denied': 'No tienes acceso a esta página.',
  'invalid-argument': 'No tienes acceso a esta página.',
  'failed-precondition': 'Esta herramienta aún no está disponible.',
  unauthenticated: 'Inicia sesión otra vez.',
}
export const LOAD_FAILED = 'No pudimos cargar la cola.'

/** The short code of a Firebase callable error ('functions/permission-denied' → 'permission-denied'). */
export function errorCode(err: unknown): string {
  const raw = (err as { code?: unknown } | null)?.code
  return typeof raw === 'string' ? raw.replace(/^functions\//, '') : 'internal'
}

/** What to say for a failed call. Never an SDK's English. */
export function errorMessage(err: unknown): string {
  return MESSAGES[errorCode(err)] ?? LOAD_FAILED
}

/** No access, whether the area is unknown or not held: the server sent nothing and logged the try. */
export const isDenied = (code: string) => code === 'permission-denied' || code === 'invalid-argument'

/**
 * Calls one team callable. `serverWords`: codes whose message the server
 * wrote for the person in Spanish (a decision's «Escribe el nombre…») and
 * that are shown as sent; every other failure gets this file's words.
 */
export async function callOps<T>(name: string, data: Record<string, unknown>, serverWords: readonly string[] = []): Promise<T> {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
  try {
    const res = await httpsCallable<Record<string, unknown>, T>(functions, name)(data)
    return res.data
  } catch (err) {
    const code = errorCode(err)
    const said = (err as { message?: unknown } | null)?.message
    const keep = serverWords.includes(code) && typeof said === 'string' && said.trim() !== '' && !/^[A-Za-z ]+$/.test(said)
    throw new OpsError(code, keep ? said : errorMessage(err))
  }
}
const call = callOps

export const opsApi = {
  /** An area's open cases; with `caseId`, that one case only (the server logs which case was tried). */
  list: (area: string, caseId?: string) => call<OpsList>('listOpsQueue', caseId === undefined ? { area } : { area, caseId }),
  take: (caseId: string, opts: { takeOver?: boolean; version?: number } = {}) =>
    call<TakeOutcome>('takeOpsCase', { caseId, ...opts }),
  release: (caseId: string) => call<ReleaseOutcome>('releaseOpsCase', { caseId }),
}
