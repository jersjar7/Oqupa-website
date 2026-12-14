// ASI-11 — la asistente's set-up on oqupa.com, its server half: the same
// `asistente.settings` command the app's set-up speaks (AS-09, platform spec
// 06 §16; oqupa/functions/lib/gateway/asistente-settings-run.js), through
// runCommand, on himself (accountKey = uid, target {kind: 'user', id: uid}).
//
//   {op: 'read'}                       → {status: 'ok', result: 'ok', settings}
//   {op: 'consent', version, textHash} → ACEPTO Y AUTORIZO: the AS-12 terms and
//                                        the third-party-AI consent, one write
//   {op: 'save', patch}                → typed preferences (expectedVersion)
//   {op: 'finish'}                     → set-up done: the drafts week
//
// Refusals come back as {code, message}; plan / not_available / forbidden
// mean she is not on for him (the page then leaves). Nothing sent or answered
// is logged.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export const LOAD_ERROR = 'No pudimos cargar tu asistente.'
export const SAVE_ERROR = 'No se pudo guardar. Inténtalo de nuevo.'

export type AsistenteState = 'not_set_up' | 'drafts_only' | 'on' | 'paused' | 'vacation' | 'off'
const STATES: readonly AsistenteState[] = ['not_set_up', 'drafts_only', 'on', 'paused', 'vacation', 'off']

export interface QuietHours { start: string; end: string }
export interface MorningReport { enabled: boolean; time: string | null }

export type TermsBlock = { type: 'p'; text: string } | { type: 'ul'; items: string[] }
export interface AsistenteTerms {
  version: string
  textHash: string
  marker: string
  title: string
  intro: TermsBlock[]
  sections: Array<{ heading: string; blocks: TermsBlock[] }>
}

export interface AsistenteSettings {
  state: AsistenteState
  draftsOnlyUntil: string | null
  /** ASI-06/ASI-12: when a pause with an end is over (ISO); null for a pause until he resumes, or not paused. */
  pausedUntil?: string | null
  setupCompleted: boolean
  consentCurrent: boolean
  introduceAs: 'la' | 'el'
  /** Null: she may write to him at any hour. */
  quietHours: QuietHours | null
  /** Null: never chosen. */
  morningReport: MorningReport | null
  /** Null: never chosen. */
  followUp: boolean | null
  version: number
  terms: AsistenteTerms
  /** AS-11: her inmobiliaria paused every asistente, or his admin turned his off; only an admin lifts it. */
  teamStop?: 'paused_all' | 'turned_off' | null
}

export type Answer =
  | { ok: true; result: string; settings: AsistenteSettings }
  | { ok: false; code: string; message: string }

/** She is not on for him: the server's word, never a network error. */
export const isGone = (code: string): boolean => code === 'plan' || code === 'not_available' || code === 'forbidden'

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const time = (v: unknown): string | null => (typeof v === 'string' && HHMM.test(v) ? v : null)
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null

function blocks(raw: unknown): TermsBlock[] {
  if (!Array.isArray(raw)) return []
  const out: TermsBlock[] = []
  for (const b of raw) {
    const o = obj(b)
    if (!o) continue
    if (o.type === 'p' && str(o.text)) out.push({ type: 'p', text: o.text as string })
    else if (o.type === 'ul' && Array.isArray(o.items)) out.push({ type: 'ul', items: o.items.filter((i): i is string => !!str(i)) })
  }
  return out
}

/** The server's settings view, read again; anything odd falls to the safe value. Null if it is not one. */
export function parseSettings(data: unknown): AsistenteSettings | null {
  const s = obj(obj(data)?.settings)
  if (!s) return null
  const t = obj(s.terms)
  if (!t || !str(t.version) || !str(t.textHash)) return null
  const p = obj(s.preferences) ?? {}
  const q = obj(p.quietHours)
  const m = obj(p.morningReport)
  const f = obj(p.quietBuyerFollowUp)
  return {
    state: STATES.includes(s.state as AsistenteState) ? (s.state as AsistenteState) : 'not_set_up',
    draftsOnlyUntil: typeof s.draftsOnlyUntil === 'string' && !Number.isNaN(Date.parse(s.draftsOnlyUntil)) ? s.draftsOnlyUntil : null,
    pausedUntil: typeof s.pausedUntil === 'string' && !Number.isNaN(Date.parse(s.pausedUntil)) ? s.pausedUntil : null,
    setupCompleted: s.setupCompleted === true,
    consentCurrent: obj(s.consent)?.current === true,
    introduceAs: s.introduceAs === 'el' ? 'el' : 'la',
    quietHours: q && time(q.start) && time(q.end) ? { start: q.start as string, end: q.end as string } : null,
    morningReport: m && typeof m.enabled === 'boolean' ? { enabled: m.enabled, time: time(m.time) } : null,
    followUp: f && typeof f.enabled === 'boolean' ? f.enabled : null,
    version: typeof s.version === 'number' && Number.isInteger(s.version) ? s.version : 0,
    teamStop: s.teamStop === 'paused_all' || s.teamStop === 'turned_off' ? s.teamStop : null,
    terms: {
      version: t.version as string,
      textHash: t.textHash as string,
      marker: str(t.marker) ?? '',
      title: str(t.title) ?? '',
      intro: blocks(t.intro),
      sections: Array.isArray(t.sections)
        ? t.sections.flatMap((x) => {
            const o = obj(x)
            return o && str(o.heading) ? [{ heading: o.heading as string, blocks: blocks(o.blocks) }] : []
          })
        : [],
    },
  }
}

async function run(uid: string, args: Record<string, unknown>, fallback: string, expectedVersion?: number): Promise<Answer> {
  let data: unknown
  try {
    const call = httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await call({
      command: 'asistente.settings',
      accountKey: uid,
      target: { kind: 'user', id: uid },
      args,
      ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      idempotencyKey: newIdempotencyKey(),
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: fallback }
  }
  const d = obj(data)
  if (d?.status === 'refused') {
    const r = obj(d.refusal)
    return {
      ok: false,
      code: str(r?.code) ?? 'error',
      message: str(r?.message) ?? fallback,
    }
  }
  if (d?.status === 'ok') {
    const settings = parseSettings(d)
    if (settings) return { ok: true, result: str(d.result) ?? 'ok', settings }
  }
  return { ok: false, code: 'error', message: fallback }
}

export const readSettings = (uid: string) => run(uid, { op: 'read' }, LOAD_ERROR)

export const giveConsent = (uid: string, terms: Pick<AsistenteTerms, 'version' | 'textHash'>) =>
  run(uid, { op: 'consent', version: terms.version, textHash: terms.textHash }, SAVE_ERROR)

/** The three answers of «Para ayudarte mejor», in one save (as the app). */
export function prefsPatch(quiet: QuietHours | null, report: string | null, follow: boolean): Record<string, unknown> {
  return {
    preferences: {
      quietHours: quiet ? { start: quiet.start, end: quiet.end } : null,
      morningReport: { enabled: report !== null, time: report },
      quietBuyerFollowUp: { enabled: follow },
    },
  }
}

export const saveSettings = (uid: string, patch: Record<string, unknown>, expectedVersion: number) =>
  run(uid, { op: 'save', patch }, SAVE_ERROR, expectedVersion)

export const finishSetup = (uid: string) => run(uid, { op: 'finish' }, SAVE_ERROR)
