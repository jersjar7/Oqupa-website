// STU-WEB-REQ — the ONE client of the automatic listing video's commands (platform spec 21 §6.13; server:
// oqupa/functions/lib/gateway/studio-video-run.js and studio-run.js), shared by the request screens (studioVideo/request/)
// and Mis proyectos (studioVideo/projects/). Every call goes through the `runCommand` callable; the server decides everything
// (who, which listing, the price, the balance) and this only sends and reads. A refusal is a value, never a throw:
//   {ok: false, code, message}  — the message is the server's Spanish sentence when it sent one, else our generic one.
// Commands (all her own uid as target, `accountKey` = her uid or `inm_<id>`):
//   consentRead / consentSet        studio.consent.read / .set        her third-party AI permission (asked once)
//   requestVideo                    studio.video.request              asks for a video of ONE listing; the photo check starts
//   readRequest                     studio.video.request.read         the check's state, weak photos, choices, photos, AI price
//   chooseForRequest                studio.video.choose               upload | improve_ai | continue
//   draftVideo                      studio.video.draft                her picks and line kept on the request as she goes (STU-DRAFT; no price)
//   quoteVideo                      studio.video.quote                the price (+ the options she picked); nothing reserved
//   generateVideo                   studio.video.generate             reserves the credits, starts the job
//   videoStatus                     studio.video.status               working | ready | failed | cancelled (+ canCancel, stage, delayed)
//   reviseVideo                     studio.video.revise               a FREE re-edit's quote (two per video), then generateVideo
//   cancelJob                       studio.cancel                     only before the first paid step; all credits back
//   listProjects / readProject      studio.projects.list / .project.read   Mis proyectos and a finished video's page
//   downloadUrl                     studio.asset.downloadUrl          a 15-minute link to a finished file
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { stableKey } from '@/app/features/studioVideo/idemKey'
import { asPresenter, type Presenter } from './presenter'
import { asShape, asShapes, type Shape } from './shape'

export const GENERIC_VIDEO_ERROR = 'No pudimos completar esto. Vuelve a intentarlo.'

export type Failure = { ok: false; code: string; message: string; credits?: number; shortfall?: number }
export type Result<T> = ({ ok: true } & T) | Failure

export type RequestState = 'analyzing' | 'ready' | 'refused' | 'failed' | 'closed'
export type Choice = 'upload' | 'improve_ai' | 'continue'
export type NotifyChannel = 'app' | 'email'
export type PhotoVerdict = 'anchor' | 'support' | 'correct' | 'omit'
/** STU-TEMPLATE: the website always sends `options.presenter`; with it the voice is implied and `voiceOver` is never sent. */
export type { Presenter }
/** STU-SHAPE-WEB: `shape` is sent only when the server says it can make it (`VideoRequest.shapes`); absent = vertical. */
export type { Shape }
export type VideoOptions = { profilePhoto: boolean; agencyLogo: boolean; aiLabelWholeVideo: boolean; voiceOver: boolean; showPhone: boolean; presenter?: Presenter; shape?: Shape }

export interface WeakPhoto { photoIndex: number; number: number; verdict: 'correct' | 'omit'; reasons: string[] }
export interface Analysis {
  outcome: 'proceed' | 'weak' | 'too_few'
  usable: number
  correctable: number
  photos: { photoIndex: number; verdict: PhotoVerdict; problems: string[] }[]
  weakPhotos: WeakPhoto[]
  choices: Choice[]
}
export interface VideoRequest {
  requestId: string
  projectId: string
  listingId: string
  state: RequestState
  options: VideoOptions
  /** STU-SHAPE-WEB: the shapes this server can make («vertical», «landscape»); empty (an older server) hides the choice. */
  shapes?: Shape[]
  /** STU-QUESTION: the extra questions this server asks (`bestOf`); empty (an older server) keeps «Una línea tuya». */
  asks?: string[]
  /** What she answered to «¿Qué es lo mejor de esta propiedad?» (kept on the request); '' = nothing. */
  bestOf?: string
  userLine: string
  notifyBy: NotifyChannel[]
  /** STU-DRAFT: when (her clock) she last changed a pick on «Revisa tu video»; null = she never did (what is kept is the request's own). */
  draftAt?: number | null
  photoCount: number
  /** The listing's own photos in the analysis's order (image-CDN keys). */
  photoKeys: string[]
  /** What «Mejorar con IA» adds to the price, for the photos the check marked correctable; null when none. */
  aiPhotos: { count: number; credits: number } | null
  analysis: Analysis | null
  choice: Choice | null
  quoteId: string | null
  refusal: string | null
  revisionsLeft: number
  /** STU-UX-NAV: the video GENERAR started, while it is being made or once delivered; null before, or after a cancel or failure. */
  job?: { projectId: string; jobId: string; state: 'working' | 'ready' } | null
}
export interface Quote { quoteId: string; credits: number; balanceAtQuote?: { available: number } | null; balanceAfter?: number | null; expiresAt: number }
export type JobState = 'working' | 'ready' | 'failed' | 'cancelled'
export interface VideoStatus {
  state: JobState
  versionId: string | null
  /** Working only: whether cancelling is still possible, and the drawn step under way (from the worker's real phase). */
  canCancel?: boolean
  stage?: 'preparing' | 'generating' | 'music' | 'editing'
  /** Working only: a step keeps failing and is being retried. Not shown yet: the state is not drawn (missing-designs). */
  delayed?: boolean
  /** Credits reserved for the job (charged on delivery). */
  credits?: number
  assetId?: string
  downloadUrl?: string
}

interface Wire {
  status?: string
  refusal?: { code?: unknown; message?: unknown } | null
  credits?: unknown
  shortfall?: unknown
  [k: string]: unknown
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** Sends one command. `key` makes a retry (or a double tap) the same request: pass a stable one for anything that writes. */
async function run(command: string, accountKey: string, uid: string, args: object, key?: string): Promise<{ ok: true; data: Wire } | Failure> {
  let data: Wire | undefined
  try {
    const call = httpsCallable<unknown, Wire>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await call({
      command, accountKey, target: { kind: 'user', id: uid }, args, idempotencyKey: key ? stableKey(key) : newIdempotencyKey(), client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
  }
  if (data && data.status !== 'refused' && typeof data.status === 'string') return { ok: true, data }
  if (data?.status === 'refused') {
    const code = typeof data.refusal?.code === 'string' ? data.refusal.code : 'error'
    const message = typeof data.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : GENERIC_VIDEO_ERROR
    return { ok: false, code, message, ...(isNum(data.credits) ? { credits: data.credits } : {}), ...(isNum(data.shortfall) ? { shortfall: data.shortfall } : {}) }
  }
  return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
}

export interface Ctx { accountKey: string; uid: string }

// ---- consent -------------------------------------------------------------------------------------------------

export async function readConsent(c: Ctx): Promise<Result<{ granted: boolean }>> {
  const r = await run('studio.consent.read', c.accountKey, c.uid, {})
  return r.ok ? { ok: true, granted: r.data.granted === true } : r
}
export async function setConsent(c: Ctx, granted: boolean): Promise<Result<{ granted: boolean }>> {
  const r = await run('studio.consent.set', c.accountKey, c.uid, { granted })
  return r.ok ? { ok: true, granted: r.data.granted === true } : r
}

// ---- the request ---------------------------------------------------------------------------------------------

export async function requestVideo(c: Ctx, args: { listingId: string; options?: Partial<VideoOptions>; userLine?: string; notifyBy?: NotifyChannel[] }, key: string): Promise<Result<{ requestId: string; projectId: string }>> {
  const r = await run('studio.video.request', c.accountKey, c.uid, args, key)
  if (!r.ok) return r
  const { requestId, projectId } = r.data
  if (typeof requestId !== 'string' || typeof projectId !== 'string') return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
  return { ok: true, requestId, projectId }
}

const OPTION_KEYS = ['profilePhoto', 'agencyLogo', 'aiLabelWholeVideo', 'voiceOver', 'showPhone'] as const
const asOptions = (o: unknown): VideoOptions => {
  const x = (o ?? {}) as Record<string, unknown>
  const presenter = asPresenter(x.presenter)
  const shape = asShape(x.shape)
  return { ...(Object.fromEntries(OPTION_KEYS.map((k) => [k, x[k] === true])) as Omit<VideoOptions, 'presenter' | 'shape'>), ...(presenter ? { presenter } : {}), ...(shape ? { shape } : {}) }
}

const ID = /^[A-Za-z0-9_-]{1,200}$/
function asJob(j: unknown): VideoRequest['job'] {
  const x = (j ?? {}) as Record<string, unknown>
  if (typeof x.projectId !== 'string' || typeof x.jobId !== 'string' || !ID.test(x.projectId) || !ID.test(x.jobId) || (x.state !== 'working' && x.state !== 'ready')) return null
  return { projectId: x.projectId, jobId: x.jobId, state: x.state }
}

export async function readRequest(c: Ctx, requestId: string): Promise<Result<{ request: VideoRequest }>> {
  const r = await run('studio.video.request.read', c.accountKey, c.uid, { requestId })
  if (!r.ok) return r
  const q = r.data.request as Partial<VideoRequest> | undefined
  const states: RequestState[] = ['analyzing', 'ready', 'refused', 'failed', 'closed']
  if (!q || typeof q.requestId !== 'string' || typeof q.projectId !== 'string' || !states.includes(q.state as RequestState)) return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
  const a = q.analysis as Analysis | null | undefined
  return {
    ok: true,
    request: {
      requestId: q.requestId, projectId: q.projectId, listingId: String(q.listingId ?? ''), state: q.state as RequestState,
      options: asOptions(q.options), shapes: asShapes(q.shapes), asks: Array.isArray(q.asks) ? q.asks.filter((a): a is string => typeof a === 'string') : [], bestOf: typeof q.bestOf === 'string' ? q.bestOf.slice(0, 400) : '', userLine: typeof q.userLine === 'string' ? q.userLine : '',
      notifyBy: Array.isArray(q.notifyBy) ? q.notifyBy.filter((n): n is NotifyChannel => n === 'app' || n === 'email') : ['app', 'email'],
      draftAt: isNum(q.draftAt) && q.draftAt > 0 ? q.draftAt : null,
      photoCount: isNum(q.photoCount) ? q.photoCount : 0,
      photoKeys: Array.isArray(q.photoKeys) ? q.photoKeys.filter((k): k is string => typeof k === 'string') : [],
      aiPhotos: q.aiPhotos && isNum(q.aiPhotos.count) && isNum(q.aiPhotos.credits) ? { count: q.aiPhotos.count, credits: q.aiPhotos.credits } : null,
      analysis: a && typeof a.outcome === 'string' ? {
        outcome: a.outcome, usable: isNum(a.usable) ? a.usable : 0, correctable: isNum(a.correctable) ? a.correctable : 0,
        photos: Array.isArray(a.photos) ? a.photos : [], weakPhotos: Array.isArray(a.weakPhotos) ? a.weakPhotos : [], choices: Array.isArray(a.choices) ? a.choices : [],
      } : null,
      choice: q.choice ?? null, quoteId: q.quoteId ?? null, refusal: q.refusal ?? null, revisionsLeft: isNum(q.revisionsLeft) ? q.revisionsLeft : 0,
      job: asJob(q.job),
    },
  }
}

export async function chooseForRequest(c: Ctx, requestId: string, choice: Choice, key?: string): Promise<Result<object>> {
  const r = await run('studio.video.choose', c.accountKey, c.uid, { requestId, choice }, key)
  return r.ok ? { ok: true } : r
}

/**
 * STU-DRAFT: keeps her picks and her line on the request (nothing is quoted, reserved or charged). `at` orders saves: the server keeps
 * the newest. A fresh key per save, so a repeated key is only ever the same save sent twice.
 */
export async function draftVideo(c: Ctx, requestId: string, picked: { options?: Partial<VideoOptions>; userLine?: string; bestOf?: string; notifyBy?: NotifyChannel[] }, at: number): Promise<Result<{ saved: boolean }>> {
  const r = await run('studio.video.draft', c.accountKey, c.uid, { requestId, at, ...picked }, `draft-${requestId}-${at}`)
  return r.ok ? { ok: true, saved: r.data.saved === true } : r
}

/** The price, with the options she picked (checked by the server before anything is quoted). A short balance still tells the price. */
export async function quoteVideo(c: Ctx, requestId: string, picked?: { options?: Partial<VideoOptions>; userLine?: string; bestOf?: string; notifyBy?: NotifyChannel[] }, key?: string): Promise<Result<{ quote: Quote }>> {
  const r = await run('studio.video.quote', c.accountKey, c.uid, { requestId, ...(picked ?? {}) }, key)
  if (!r.ok) return r
  const d = r.data
  if (typeof d.quoteId !== 'string' || !isNum(d.credits)) return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
  const bal = d.balanceAtQuote as { available?: unknown } | undefined
  return {
    ok: true,
    quote: {
      quoteId: d.quoteId, credits: d.credits, expiresAt: isNum(d.expiresAt) ? d.expiresAt : 0,
      balanceAtQuote: bal && isNum(bal.available) ? { available: bal.available } : null,
      balanceAfter: isNum(d.balanceAfter) ? d.balanceAfter : null,
    },
  }
}

export type Started = { jobId: string; projectId: string; credits: number } | { spendRequest: true; expiresAt: number }
export async function generateVideo(c: Ctx, quoteId: string, expectedCredits: number, key: string): Promise<Result<{ started: Started }>> {
  const r = await run('studio.video.generate', c.accountKey, c.uid, { quoteId, expectedCredits }, key)
  if (!r.ok) return r
  const d = r.data
  if (d.status === 'spend_request') return { ok: true, started: { spendRequest: true, expiresAt: isNum(d.expiresAt) ? d.expiresAt : 0 } }
  if (typeof d.jobId !== 'string' || typeof d.projectId !== 'string') return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
  return { ok: true, started: { jobId: d.jobId, projectId: d.projectId, credits: isNum(d.credits) ? d.credits : expectedCredits } }
}

export async function videoStatus(c: Ctx, projectId: string, jobId: string): Promise<Result<{ video: VideoStatus }>> {
  const r = await run('studio.video.status', c.accountKey, c.uid, { projectId, jobId })
  if (!r.ok) return r
  const d = r.data
  const states: JobState[] = ['working', 'ready', 'failed', 'cancelled']
  if (!states.includes(d.state as JobState)) return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
  return {
    ok: true,
    video: {
      state: d.state as JobState, versionId: typeof d.versionId === 'string' ? d.versionId : null,
      ...(typeof d.canCancel === 'boolean' ? { canCancel: d.canCancel } : {}),
      ...(d.stage === 'preparing' || d.stage === 'generating' || d.stage === 'music' || d.stage === 'editing' ? { stage: d.stage } : {}),
      ...(typeof d.delayed === 'boolean' ? { delayed: d.delayed } : {}),
      ...(isNum(d.credits) ? { credits: d.credits } : {}),
      ...(typeof d.assetId === 'string' ? { assetId: d.assetId } : {}),
      ...(typeof d.downloadUrl === 'string' ? { downloadUrl: d.downloadUrl } : {}),
    },
  }
}

export async function reviseVideo(c: Ctx, args: { projectId: string; parentVersionId: string; userLine?: string; options?: Partial<VideoOptions> }, key?: string): Promise<Result<{ quote: Quote }>> {
  const r = await run('studio.video.revise', c.accountKey, c.uid, args, key)
  if (!r.ok) return r
  const d = r.data
  if (typeof d.quoteId !== 'string' || !isNum(d.credits)) return { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR }
  return { ok: true, quote: { quoteId: d.quoteId, credits: d.credits, expiresAt: isNum(d.expiresAt) ? d.expiresAt : 0 } }
}

/** Cancels a job that has not started a paid step. Refused `already_started` afterwards. */
export async function cancelJob(c: Ctx, jobId: string, key?: string): Promise<Result<object>> {
  const r = await run('studio.cancel', c.accountKey, c.uid, { jobId }, key)
  return r.ok ? { ok: true } : r
}

// ---- Mis proyectos (the other builder's screens use these; answers are the server's, field lists in studio/answers.js) ----

export type Json = Record<string, unknown>
export async function listProjects(c: Ctx): Promise<Result<{ projects: Json[] }>> {
  const r = await run('studio.projects.list', c.accountKey, c.uid, {})
  return r.ok ? { ok: true, projects: Array.isArray(r.data.projects) ? (r.data.projects as Json[]) : [] } : r
}
export async function readProject(c: Ctx, projectId: string): Promise<Result<{ project: Json }>> {
  const r = await run('studio.project.read', c.accountKey, c.uid, { projectId })
  return r.ok && r.data.project ? { ok: true, project: r.data.project as Json } : r.ok ? { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR } : r
}
export async function downloadUrl(c: Ctx, projectId: string, assetId: string, withoutLabel = false): Promise<Result<{ url: string }>> {
  const r = await run('studio.asset.downloadUrl', c.accountKey, c.uid, { projectId, assetId, ...(withoutLabel ? { withoutLabel: true } : {}) })
  return r.ok && typeof r.data.url === 'string' ? { ok: true, url: r.data.url } : r.ok ? { ok: false, code: 'error', message: GENERIC_VIDEO_ERROR } : r
}
