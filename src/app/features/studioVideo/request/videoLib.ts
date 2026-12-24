// STU-WEB-REQ — the small pure helpers of the request screens (tested in __tests__/videoLib.test.ts).
import { REASON, REASON_NOUN } from './videoWords'
import type { Analysis, VideoRequest } from '../studioVideoApi'

export const LINE_MAX = 100

/**
 * Her own line, as the server will check it (auto-spec.js cleanUserLine): letters, digits and plain punctuation only, at most
 * 100 characters, no link, e-mail or phone-like run. Checked here too so the field says so BEFORE anything is sent.
 */
export function lineProblem(v: string): 'long' | 'bad' | null {
  const t = v.normalize('NFC').replace(/\s+/g, ' ').trim()
  if (t.length > LINE_MAX) return 'long'
  if (!/^[\p{L}\p{N} .,;:!?¡¿()'"«»-]*$/u.test(t)) return 'bad'
  if (/\d[\d .-]{5,}\d/.test(t) || (t.match(/\d/g) ?? []).length > 6) return 'bad'
  if (/[\p{L}\p{N}]\.[\p{L}]{2,}/u.test(t) || /\b(www|http|https)\b/i.test(t)) return 'bad'
  return null
}

export interface PhotoCell { index: number; key: string | null; reason: string | null }

/** The photos of the check, split as drawn: those that may come out wrong (with why) and those that work. */
export function splitPhotos(req: VideoRequest): { weak: PhotoCell[]; good: PhotoCell[]; omitted: PhotoCell[] } {
  const a: Analysis | null = req.analysis
  const weak: PhotoCell[] = []
  const good: PhotoCell[] = []
  const omitted: PhotoCell[] = []
  for (const p of a?.photos ?? []) {
    const cell: PhotoCell = {
      index: p.photoIndex,
      key: req.photoKeys[p.photoIndex] ?? null,
      reason: p.problems.map((c) => REASON[c]).filter(Boolean)[0] ?? null,
    }
    if (p.verdict === 'anchor' || p.verdict === 'support') good.push(cell)
    else if (p.verdict === 'correct') weak.push(cell)
    else if (p.problems.some((c) => c !== 'duplicate')) { weak.push(cell); omitted.push(cell) }
  }
  return { weak, good, omitted }
}

/** «La oscura y la borrosa.» — what «Mejorarlas con IA» is about, from the reasons of the correctable photos. */
export function improveNote(req: VideoRequest): string {
  const counts = new Map<string, number>()
  for (const p of req.analysis?.photos ?? []) {
    if (p.verdict !== 'correct') continue
    const code = p.problems.find((c) => REASON_NOUN[c])
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  const parts = [...counts].map(([c, n]) => REASON_NOUN[c]![n > 1 ? 1 : 0])
  if (parts.length === 0) return ''
  const text = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`
}

/** What the video costs without the AI photo improvement, and the improvement's own part. */
export function priceSplit(total: number, req: VideoRequest): { video: number; ai: number; photos: number } {
  if (req.choice !== 'improve_ai' || !req.aiPhotos) return { video: total, ai: 0, photos: 0 }
  const ai = Math.min(req.aiPhotos.credits, total)
  return { video: total - ai, ai, photos: req.aiPhotos.count }
}

export const usableCount = (req: VideoRequest): number => (req.analysis ? req.analysis.usable + req.analysis.correctable : 0)

/** Polls until `done` says so, every `ms`, up to `limitMs`; stops at once when `isStopped()`. -> 'done' | 'timeout' | 'stopped'. */
export async function pollUntil(step: () => Promise<boolean>, { ms = 2500, limitMs = 5 * 60_000, isStopped, wait = (t: number) => new Promise<void>((r) => setTimeout(r, t)) }: { ms?: number; limitMs?: number; isStopped: () => boolean; wait?: (t: number) => Promise<void> }): Promise<'done' | 'timeout' | 'stopped'> {
  let waited = 0
  for (;;) {
    if (isStopped()) return 'stopped'
    if (await step()) return 'done'
    if (waited >= limitMs) return 'timeout'
    await wait(ms)
    waited += ms
  }
}
