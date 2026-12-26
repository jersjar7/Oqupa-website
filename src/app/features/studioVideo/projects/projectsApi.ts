// STU-WEB-PROJ — the calls behind Mis proyectos, the video page and Rehacer. Every one goes through the command gateway
// (`runCommand`, oqupa/functions/lib/gateway/studio-run.js and studio-video-run.js); the server decides who may see what and what a
// re-edit costs. This file only sends and reads, and keeps ONLY the fields a screen draws (nothing else the server sent is kept).
// The coordinator folds the gateway `send` with STU-WEB-REQ's studioVideoApi.ts at merge; the command names are the same.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { stableKey } from '@/app/features/studioVideo/idemKey'
import { asPresenter, type Presenter } from '../presenter'
import { asShape, type Shape } from '../shape'
import { GENERIC, REFUSALS } from './projectsWords'

export type ProjectStatus = 'draft' | 'running' | 'ready' | 'partial' | 'failed' | 'cancelled'
const STATUSES: readonly ProjectStatus[] = ['draft', 'running', 'ready', 'partial', 'failed', 'cancelled']

export interface Ctx { uid: string; accountKey: string }
export interface ProjectRow {
  projectId: string
  title: string
  kind: string
  status: ProjectStatus
  via: string
  listingId: string | null
  favorite: boolean
  currentVersionId: string | null
  createdAtMs: number | null
  updatedAtMs: number | null
  /** STU-SHAPE-WEB: the video's shape; undefined while the server does not say (it then reads as plain «Video»). */
  shape?: Shape
  /** The finished video's length in seconds, when the server says it (Mis proyectos: «· 32 s»). */
  durationSec?: number
}
export interface Deliverable { kind: string; status: string; credits: number | null; url: string | null; posterUrl: string | null }
export interface Version {
  versionId: string
  number: number
  parentVersionId: string | null
  status: string
  createdAtMs: number | null
  finishedAtMs: number | null
  deliverables: Deliverable[]
}
export interface Options { profilePhoto: boolean; agencyLogo: boolean; aiLabelWholeVideo: boolean; voiceOver: boolean; showPhone: boolean; presenter?: Presenter; shape?: Shape }
export interface VideoInfo { requestId: string; mine: boolean; options: Options; userLine: string; /** STU-QUESTION: her answer to «¿Qué es lo mejor…?» ('' for older videos). */ bestOf?: string; revisionsLeft: number; revising: boolean; versionLines: Record<string, string> }
/** STU-UX-NAV: the request behind an automatic video (its id only for the person who asked) and its live job. */
export interface ProjectRequest { requestId: string | null; jobId: string | null; jobState: 'working' | 'ready' | null }
export interface ProjectDetail extends ProjectRow { versions: Version[]; video: VideoInfo | null; request?: ProjectRequest | null }

export type Failure = { ok: false; code: string; message: string }
export type Outcome<T> = ({ ok: true } & T) | Failure

const fail = (code = 'error'): Failure => ({ ok: false, code, message: Object.prototype.hasOwnProperty.call(REFUSALS, code) ? REFUSALS[code]! : GENERIC })

interface Gateway { status?: unknown; refusal?: { code?: unknown } | null; [k: string]: unknown }

async function send(ctx: Ctx, command: string, args: object, idempotencyKey: string = newIdempotencyKey()): Promise<Outcome<{ data: Gateway }>> {
  let data: Gateway | undefined
  try {
    const call = httpsCallable<unknown, Gateway>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await call({ command, accountKey: ctx.accountKey, target: { kind: 'user', id: ctx.uid }, args, idempotencyKey: stableKey(idempotencyKey), client: { app: 'web' } }))
  } catch {
    return fail()
  }
  if (data?.status === 'refused') return fail(typeof data.refusal?.code === 'string' ? data.refusal.code : 'invalid')
  if (!data || typeof data.status !== 'string') return fail()
  return { ok: true, data }
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
/** Only a signed https link is ever put in a <video>, an <img> or a download. */
export const httpsUrl = (v: unknown): string | null => {
  if (typeof v !== 'string') return null
  try { return new URL(v).protocol === 'https:' ? v : null } catch { return null }
}

/** The row's own `shape`, else the shape of what she chose (`video.options.shape`). */
const shapeOf = (p: Record<string, unknown>): Shape | undefined => asShape(p.shape) ?? asShape(rec(rec(p.video).options).shape)

export function asRow(x: unknown): ProjectRow | null {
  const p = rec(x)
  const projectId = str(p.projectId)
  const status = STATUSES.find((s) => s === p.status)
  if (!projectId || !status) return null
  return {
    projectId,
    title: str(p.title) ?? 'Proyecto',
    kind: str(p.kind) ?? 'video',
    status,
    via: str(p.via) ?? 'oqupa_ia',
    listingId: str(rec(p.property).listingId),
    favorite: p.favorite === true,
    currentVersionId: str(p.currentVersionId),
    createdAtMs: num(p.createdAt),
    updatedAtMs: num(p.updatedAt),
    ...(shapeOf(p) ? { shape: shapeOf(p) } : {}),
    ...(num(p.durationSec) !== null && num(p.durationSec)! > 0 ? { durationSec: Math.round(num(p.durationSec)!) } : {}),
  }
}

function asVersion(x: unknown): Version | null {
  const v = rec(x)
  const versionId = str(v.versionId)
  if (!versionId || num(v.number) === null) return null
  const deliverables = (Array.isArray(v.deliverables) ? v.deliverables : []).map((d): Deliverable => {
    const r = rec(d)
    return { kind: str(r.kind) ?? 'video', status: str(r.status) ?? 'pending', credits: num(r.credits), url: httpsUrl(r.url), posterUrl: httpsUrl(r.posterUrl) }
  })
  return { versionId, number: num(v.number)!, parentVersionId: str(v.parentVersionId), status: str(v.status) ?? 'running', createdAtMs: num(v.createdAt), finishedAtMs: num(v.finishedAt), deliverables }
}

function asVideo(x: unknown): VideoInfo | null {
  const v = rec(x)
  const requestId = str(v.requestId)
  if (!requestId) return null
  const o = rec(v.options)
  const lines: Record<string, string> = {}
  for (const [k, t] of Object.entries(rec(v.versionLines))) if (typeof t === 'string') lines[k] = t
  return {
    requestId,
    mine: v.mine !== false,
    options: { profilePhoto: o.profilePhoto === true, agencyLogo: o.agencyLogo === true, aiLabelWholeVideo: o.aiLabelWholeVideo === true, voiceOver: o.voiceOver === true, showPhone: o.showPhone === true, ...(asPresenter(o.presenter) ? { presenter: asPresenter(o.presenter) } : {}), ...(asShape(o.shape) ? { shape: asShape(o.shape) } : {}) },
    userLine: typeof v.userLine === 'string' ? v.userLine : '',
    ...(typeof v.bestOf === 'string' && v.bestOf ? { bestOf: v.bestOf } : {}),
    revisionsLeft: Math.max(0, Math.min(2, Math.trunc(num(v.revisionsLeft) ?? 0))),
    revising: v.revising === true,
    versionLines: lines,
  }
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,200}$/
const safeId = (v: unknown): string | null => (typeof v === 'string' && SAFE_ID.test(v) ? v : null)
function asRequest(x: unknown): ProjectRequest | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null
  const r = x as Record<string, unknown>
  const jobId = safeId(r.jobId)
  return { requestId: safeId(r.requestId), jobId, jobState: jobId && (r.jobState === 'working' || r.jobState === 'ready') ? r.jobState : null }
}

/** `studio.projects.list`: what she may see, most recent first. */
export async function listProjects(ctx: Ctx): Promise<Outcome<{ projects: ProjectRow[] }>> {
  const out = await send(ctx, 'studio.projects.list', {})
  if (!out.ok) return out
  const raw = out.data.projects
  if (!Array.isArray(raw)) return fail()
  return { ok: true, projects: raw.map(asRow).filter((r): r is ProjectRow => r !== null) }
}

/** `studio.project.read`: one project with its versions, fresh 15-minute links and (for a video) what she chose. */
export async function readProject(ctx: Ctx, projectId: string): Promise<Outcome<{ project: ProjectDetail }>> {
  const out = await send(ctx, 'studio.project.read', { projectId })
  if (!out.ok) return out
  const p = rec(out.data.project)
  const row = asRow(p)
  if (!row) return fail()
  const versions = (Array.isArray(p.versions) ? p.versions : []).map(asVersion).filter((v): v is Version => v !== null)
  return { ok: true, project: { ...row, versions, video: asVideo(p.video), request: asRequest(p.request) } }
}

/** «Restaurar»: the chosen version becomes the current one. Free; nothing is regenerated. */
export async function restoreVersion(ctx: Ctx, projectId: string, versionId: string): Promise<Outcome<unknown>> {
  const out = await send(ctx, 'studio.version.setCurrent', { projectId, versionId })
  return out.ok ? { ok: true } : out
}

/**
 * «Rehacer gratis»: the free re-edit's quote, then its start. `keys` are kept by the caller while the answer is unknown, so a retry
 * after a lost answer is the same request and never makes two re-edits.
 */
export interface ReviseKeys { revise: string; generate: string }
export const newReviseKeys = (): ReviseKeys => ({ revise: newIdempotencyKey(), generate: newIdempotencyKey() })

export async function reviseVideo(ctx: Ctx, a: { projectId: string; parentVersionId: string; userLine: string }, keys: ReviseKeys): Promise<Outcome<{ jobId: string }>> {
  const args: { projectId: string; parentVersionId: string; userLine?: string } = { projectId: a.projectId, parentVersionId: a.parentVersionId }
  if (a.userLine.trim()) args.userLine = a.userLine.trim()
  const q = await send(ctx, 'studio.video.revise', args, keys.revise)
  if (!q.ok) return q
  const quoteId = str(q.data.quoteId)
  // A free change costs nothing: if the server ever priced it, nothing is started.
  if (!quoteId || q.data.credits !== 0) return fail()
  const g = await send(ctx, 'studio.video.generate', { quoteId, expectedCredits: 0 }, keys.generate)
  if (!g.ok) return g
  const jobId = str(g.data.jobId)
  return g.data.status === 'accepted' && jobId ? { ok: true, jobId } : fail()
}

/**
 * STU-RETRY — «INTENTAR NUEVAMENTE» after a failed first video: the server reopens the same request (its photo check, her choices,
 * her line and how to tell her are kept on it) and answers its id, so «Revisa tu video» opens for it. Nothing is written, reserved or
 * charged; the price is quoted on that page and nothing is spent until GENERAR VIDEO. A refusal (photos changed, request gone, a video
 * still being made) is a failure, and the page then opens the Estudio home with the property chosen, as before.
 */
export async function retryVideo(ctx: Ctx, requestId: string): Promise<Outcome<{ requestId: string }>> {
  const out = await send(ctx, 'studio.video.retry', { requestId })
  if (!out.ok) return out
  const id = safeId(out.data.requestId)
  return out.data.status === 'ok' && id ? { ok: true, requestId: id } : fail()
}

/** A fresh 15-minute link for one deliverable (the page's own link may have expired). */
export async function freshDownloadUrl(ctx: Ctx, projectId: string, versionId: string): Promise<string | null> {
  const out = await readProject(ctx, projectId)
  if (!out.ok) return null
  const v = out.project.versions.find((x) => x.versionId === versionId)
  return v?.deliverables.find((d) => d.kind === 'video' && d.status === 'ready')?.url ?? null
}
