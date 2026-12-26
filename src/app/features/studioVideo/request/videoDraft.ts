// STU-DRAFT — «Revisa tu video» keeps what she chose and typed on her REQUEST (server), as she makes it, so it follows her account to
// another device and survives closing the browser. This module is pure (no React, no network): what is sent, which copy wins when the
// page opens, and the saver that sends it (debounced, one at a time, in order, silent on failure). The tab copy in sessionStorage
// (videoReturn.ts) stays as the instant copy.
import type { NotifyChannel, VideoOptions, VideoRequest } from '../studioVideoApi'
import { asPresenter, type Presenter } from '../presenter'
import { asShape, DEFAULT_SHAPE, type Shape } from '../shape'
import { lineProblem } from './videoLib'

// STU-TEMPLATE: the voice is the presenter's, so «voiceOver» is not a pick of this page and is never sent from it.
export interface Picks {
  options: Pick<VideoOptions, 'profilePhoto' | 'agencyLogo' | 'aiLabelWholeVideo' | 'showPhone'>
  presenter: Presenter
  /** STU-SHAPE-WEB: vertical unless she chose horizontal. */
  shape: Shape
  line: string
  /** STU-QUESTION: her answer to «¿Qué es lo mejor de esta propiedad?» (up to 400). */
  bestOf: string
  notifyBy: NotifyChannel[]
  /** When (her clock) she last changed a pick here; 0 = never changed. Ordering only, against the server's `draftAt`. */
  at?: number
}

/** What is saved on the request. A field that would be refused is left out (the server keeps the one it has). */
export interface DraftPayload {
  options: { profilePhoto: boolean; agencyLogo: boolean; aiLabelWholeVideo: boolean; showPhone: boolean; presenter: Presenter; shape?: Shape }
  userLine?: string
  bestOf?: string
  notifyBy?: NotifyChannel[]
}

/** `shapeChoice`: the server says it can make a horizontal video; only then is a shape ever sent (an older server would refuse it). */
export interface Who { phoneVerified: boolean; company: boolean; shapeChoice?: boolean; /** the server asks «¿Qué es lo mejor…?»: only then is `bestOf` ever sent */ bestOfAsked?: boolean }

export function draftOf(p: Picks, who: Who): DraftPayload {
  const line = p.line.trim()
  return {
    options: {
      profilePhoto: p.options.profilePhoto === true,
      agencyLogo: who.company && p.options.agencyLogo === true,
      aiLabelWholeVideo: p.options.aiLabelWholeVideo === true,
      showPhone: who.phoneVerified && p.options.showPhone === true,
      presenter: p.presenter,
      ...(who.shapeChoice ? { shape: p.shape } : {}),
    },
    ...(lineProblem(line) === null ? { userLine: line } : {}),
    ...(who.bestOfAsked ? { bestOf: p.bestOf.trim().slice(0, BEST_MAX) } : {}),
    ...(p.notifyBy.length > 0 ? { notifyBy: p.notifyBy } : {}),
  }
}

export const BEST_MAX = 400
const CHANNELS: NotifyChannel[] = ['app', 'email']
const cleanChannels = (v: unknown): NotifyChannel[] | null => (Array.isArray(v) ? CHANNELS.filter((c) => v.includes(c)) : null)
const cleanBest = (v: unknown): string => (typeof v === 'string' ? v.slice(0, BEST_MAX) : '')
const cleanLine = (v: unknown): string => (typeof v === 'string' && lineProblem(v) === null ? v : '')

/** The tab's copy, field by field: anything odd is dropped, never a reason to refuse to open. */
function readTab(raw: unknown, company: boolean): Picks | null {
  if (!raw || typeof raw !== 'object') return null
  const x = raw as Record<string, unknown>
  const o = x.options
  const notify = cleanChannels(x.notifyBy)
  if (!o || typeof o !== 'object' || !notify) return null
  const opt = o as Record<string, unknown>
  return {
    options: { profilePhoto: opt.profilePhoto === true, agencyLogo: company && opt.agencyLogo === true, aiLabelWholeVideo: opt.aiLabelWholeVideo === true, showPhone: opt.showPhone === true },
    presenter: asPresenter(x.presenter) ?? 'woman',
    shape: asShape(x.shape) ?? DEFAULT_SHAPE,
    line: cleanLine(x.line),
    bestOf: cleanBest(x.bestOf),
    notifyBy: notify,
    at: typeof x.at === 'number' && Number.isFinite(x.at) && x.at > 0 ? x.at : 0,
  }
}

/** What the server holds, as picks: her draft when she made one (even all unticked), else what a quote kept, else the drawn defaults. */
const draftAtOf = (r: VideoRequest): number | null => (typeof r.draftAt === 'number' && Number.isFinite(r.draftAt) && r.draftAt > 0 ? r.draftAt : null)

export function fromRequest(request: VideoRequest, company: boolean): Picks {
  const o = request.options
  const notify = request.notifyBy.length ? request.notifyBy : CHANNELS
  const line = cleanLine(request.userLine)
  const bestOf = cleanBest(request.bestOf)
  const draftAt = draftAtOf(request)
  if (draftAt !== null) {
    return {
      options: { profilePhoto: o.profilePhoto, agencyLogo: company && o.agencyLogo, aiLabelWholeVideo: o.aiLabelWholeVideo, showPhone: o.showPhone },
      presenter: asPresenter(o.presenter) ?? 'woman', shape: asShape(o.shape) ?? DEFAULT_SHAPE, line, bestOf, notifyBy: notify, at: draftAt,
    }
  }
  // The voice comes with the presenter, on every new request: it is not a sign that she chose anything here.
  const kept = request.quoteId !== null || request.userLine !== '' || bestOf !== '' || Object.entries(o).some(([k, v]) => k !== 'voiceOver' && v === true)
  return {
    options: kept
      ? { profilePhoto: o.profilePhoto, agencyLogo: company && o.agencyLogo, aiLabelWholeVideo: o.aiLabelWholeVideo, showPhone: o.showPhone }
      : { profilePhoto: true, agencyLogo: company, aiLabelWholeVideo: false, showPhone: false },
    presenter: asPresenter(o.presenter) ?? 'woman', shape: asShape(o.shape) ?? DEFAULT_SHAPE, line, bestOf, notifyBy: notify, at: 0,
  }
}

export interface Start { picks: Picks; source: 'tab' | 'server'; /** what the server is believed to hold now (the saver's baseline) */ confirmed: DraftPayload }

/**
 * Which copy the page opens with, newest choice first. The tab's copy wins only when it is newer than the server's draft (or the
 * server has no draft: an older tab, or a save that never landed); otherwise the server's request (her draft, else what a quote kept,
 * else the drawn defaults). The baseline is the server's own state, so a tab copy that differs from it is saved once on opening.
 */
export function startPicks(tab: unknown, request: VideoRequest, who: Who): Start {
  const server = fromRequest(request, who.company)
  const confirmed = draftOf(server, who)
  const mine = readTab(tab, who.company)
  const draftAt = draftAtOf(request)
  // Only a copy she really changed (a real time) can beat the server's state: an untouched copy is just the page's own start.
  if (mine && (mine.at ?? 0) > (draftAt ?? 0)) return { picks: mine, source: 'tab', confirmed }
  return { picks: server, source: 'server', confirmed }
}

// ---- the saver -------------------------------------------------------------------------------------------------------------

export type SendResult = { ok: true } | { ok: false; code: string }
/** The server said no for good (the video started, the request closed or moved): nothing more is worth sending. */
const FINAL = ['already_started', 'stale', 'not_found', 'not_available']

export interface DraftSaver {
  /** Her choices changed. Nothing is sent when they equal what the server holds. */
  schedule(p: DraftPayload, at?: number): void
  /** What the server is believed to hold (the page just opened with it). */
  seed(p: DraftPayload): void
  /** Sends what is waiting now, one at a time after any save in flight; resolves when the server answered. */
  flush(): Promise<void>
  /** GENERAR / COMPRAR: sends what is waiting, waits for it, and sends nothing more until release() or close(). */
  hold(maxMs?: number): Promise<void>
  release(): void
  /** Nothing more is ever sent (the video started). */
  close(): void
}

export interface SaverOptions { delayMs?: number; now?: () => number }

export function createDraftSaver(send: (p: DraftPayload, at: number) => Promise<SendResult>, opts: SaverOptions = {}): DraftSaver {
  const delayMs = opts.delayMs ?? 1200
  const now = opts.now ?? Date.now
  let confirmed: string | null = null
  let pending: { p: DraftPayload; at: number } | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let chain: Promise<void> = Promise.resolve()
  let closed = false
  let held = false
  let lastAt = 0
  let latest: DraftPayload | null = null
  let lateHold = false // a hold gave up on a save still in flight

  const stop = () => { if (timer !== null) { clearTimeout(timer); timer = null } }
  // One save at a time, in order: a newer save is never overtaken by an older one, and none starts while another is in flight.
  const step = async (forced: boolean) => {
    if (closed || !pending || (held && !forced)) return
    const mine = pending
    pending = null
    const body = JSON.stringify(mine.p)
    if (body === confirmed) return
    const at = Math.max(mine.at, lastAt + 1)
    lastAt = at
    let out: SendResult
    try { out = await send(mine.p, at) } catch { out = { ok: false, code: 'error' } }
    if (out.ok) { confirmed = body; return }
    if (FINAL.includes(out.code)) { closed = true; pending = null; stop() } // otherwise silent: the next change sends everything again
  }
  const run = (forced = false) => { chain = chain.then(() => step(forced)); return chain }
  const arm = () => { stop(); if (!closed && !held && pending) timer = setTimeout(() => { timer = null; void run() }, delayMs) }

  return {
    seed(p) { confirmed = JSON.stringify(p) },
    schedule(p, at = now()) {
      if (closed) return
      pending = { p, at }
      latest = p
      arm()
    },
    flush() { stop(); return run(true) },
    // A hung save must not hold up GENERAR (its quote sends every pick anyway): give up after maxMs. A save that lands late is followed
    // by the latest picks once released, so it can never stay on top; after close() nothing more is sent.
    async hold(maxMs = 3000) {
      held = true; stop()
      let timeout: ReturnType<typeof setTimeout> | undefined
      const gaveUp = new Promise<boolean>((res) => { timeout = setTimeout(() => res(true), maxMs) })
      const timedOut = await Promise.race([run(true).then(() => false), gaveUp])
      clearTimeout(timeout)
      if (timedOut) lateHold = true
    },
    release() {
      held = false
      if (lateHold && !closed && latest && !pending) pending = { p: latest, at: Math.max(now(), lastAt + 1) }
      lateHold = false
      arm()
    },
    close() { closed = true; pending = null; stop() },
  }
}
