// ASI-13 — Conversaciones' server half. Nothing new on the server: the same
// reads and commands as the app's ASI-07 (spec 06 §16.11).
//
//   his chats        conversations where asesorUid == him, newest 100
//                    (rules: his own chats only, behind `asistenteHomeRead`)
//   one chat's copy  conversations/{id}/messages (newest 200) and
//                    leftForAsesor (her words left for him past 24 h)
//   commands         runCommand `asistente.handback` {answer yes|me},
//                    `asistente.block` {op}, `asistente.reportReply`
//                    {messageId, reason}, `asistente.replyWindow` {noticeId};
//                    target {kind: 'conversation', id}
//
// Nothing a buyer or he wrote is logged. Every client write under a chat is
// refused by the rules: nothing here can write to a buyer (DEC-5).
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { db } from '@/lib/firebase'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { COPY, toMs, type Doc } from './conversationsWords'

export const CHATS_READ = 100
export const MESSAGES_READ = 200

/** Firestore Timestamps become epoch ms, everywhere in the object. */
export function plain(v: unknown): unknown {
  if (v == null || typeof v !== 'object') return v
  if (typeof (v as { toMillis?: unknown }).toMillis === 'function') return toMs(v)
  if (Array.isArray(v)) return v.map(plain)
  const out: Doc = {}
  for (const [k, x] of Object.entries(v as Doc)) out[k] = plain(x)
  return out
}

const pairs = (docs: { id: string; data: () => unknown }[]): [string, Doc][] => docs.map((d) => [d.id, plain(d.data()) as Doc])

export async function readChats(uid: string): Promise<[string, Doc][]> {
  const snap = await getDocs(query(collection(db, 'conversations'), where('asesorUid', '==', uid), orderBy('lastMessageAt', 'desc'), limit(CHATS_READ)))
  return pairs(snap.docs)
}

/** The last few messages, for the list's line. */
export async function readLatestMessages(convId: string): Promise<[string, Doc][]> {
  const snap = await getDocs(query(collection(db, 'conversations', convId, 'messages'), orderBy('at', 'desc'), limit(5)))
  return pairs(snap.docs)
}

export async function readChat(convId: string): Promise<Doc | null> {
  const d = await getDoc(doc(db, 'conversations', convId))
  return d.exists() ? (plain(d.data()) as Doc) : null
}

export async function readMessages(convId: string): Promise<[string, Doc][]> {
  const snap = await getDocs(query(collection(db, 'conversations', convId, 'messages'), orderBy('at', 'desc'), limit(MESSAGES_READ)))
  return pairs(snap.docs).reverse()
}

export async function readLeftNotices(convId: string): Promise<[string, Doc][]> {
  const snap = await getDocs(collection(db, 'conversations', convId, 'leftForAsesor'))
  return pairs(snap.docs)
}

export type ConvAnswer =
  | { ok: true; result: string; whatsappUrl: string | null; windowClosed: boolean; data: Doc }
  | { ok: false; code: string; message: string }

async function run(uid: string, command: string, convId: string, args: Record<string, unknown>): Promise<ConvAnswer> {
  if (!uid) return { ok: false, code: 'unauthenticated', message: 'Vuelve a iniciar sesión.' }
  let data: unknown
  try {
    const call = httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await call({
      command,
      accountKey: uid,
      target: { kind: 'conversation', id: convId },
      args,
      idempotencyKey: newIdempotencyKey(),
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: COPY.failed }
  }
  const d = data && typeof data === 'object' ? (data as Doc) : null
  if (d?.status === 'ok') {
    const s = (k: string) => (typeof d[k] === 'string' && d[k] ? (d[k] as string) : null)
    return { ok: true, result: s('result') ?? 'ok', whatsappUrl: s('whatsappUrl'), windowClosed: d.windowClosed === true, data: d }
  }
  const r = d?.refusal && typeof d.refusal === 'object' ? (d.refusal as Doc) : null
  // Server words are for the team; he reads one plain Spanish line (brand rule).
  return { ok: false, code: typeof r?.code === 'string' && r.code ? r.code : 'error', message: COPY.failed }
}

/** SÍ, QUE SIGA (yes) / RESPONDO YO (me). */
export const handback = (uid: string, convId: string, yes: boolean, handbackId?: string | null) =>
  run(uid, 'asistente.handback', convId, { answer: yes ? 'yes' : 'me', ...(handbackId ? { handbackId } : {}) })

export const setBlocked = (uid: string, convId: string, block: boolean) =>
  run(uid, 'asistente.block', convId, { op: block ? 'block' : 'unblock' })

export const reportReply = (uid: string, convId: string, messageId: string, reason: string) =>
  run(uid, 'asistente.reportReply', convId, { messageId, reason })

/** ENVIAR POR WHATSAPP: her words and the buyer's number, for his own WhatsApp. */
export const replyWindow = (uid: string, convId: string, noticeId: string) =>
  run(uid, 'asistente.replyWindow', convId, { noticeId })

// IA-36 — the draft his own AI (ChatGPT, Claude) left in a chat. Oqupa never sends it (DEC-5).
export interface AiDraft { id: string; text: string; provider: string; mode: string }
export type AiDraftRead = { ok: true; draft: AiDraft | null } | { ok: false }
export type AiDraftUse = { ok: true; stale: true } | { ok: true; stale: false; text: string; whatsappUrl: string | null } | { ok: false }

/** The open draft of this chat, or null. A failed read is `ok: false` (the page stays as it was). */
export async function readAiDraft(uid: string, convId: string): Promise<AiDraftRead> {
  const a = await run(uid, 'asistente.aiDraftUse', convId, { op: 'read' })
  if (!a.ok) return { ok: false }
  const d = a.data.draft
  if (!d || typeof d !== 'object') return { ok: true, draft: null }
  const x = d as Doc
  if (typeof x.id !== 'string' || typeof x.text !== 'string' || !x.id || !x.text) return { ok: true, draft: null }
  return { ok: true, draft: { id: x.id, text: x.text, provider: typeof x.provider === 'string' ? x.provider : '', mode: typeof x.mode === 'string' ? x.mode : '' } }
}

/** USAR BORRADOR: the text and the buyer's number, for his own WhatsApp. */
export async function claimAiDraft(uid: string, convId: string, draftId: string): Promise<AiDraftUse> {
  const a = await run(uid, 'asistente.aiDraftUse', convId, { draftId, op: 'use' })
  if (!a.ok) return { ok: false }
  if (a.result === 'stale') return { ok: true, stale: true }
  const text = typeof a.data.text === 'string' ? a.data.text : ''
  return { ok: true, stale: false, text, whatsappUrl: a.whatsappUrl }
}

export async function discardAiDraft(uid: string, convId: string, draftId: string): Promise<{ ok: boolean }> {
  const a = await run(uid, 'asistente.aiDraftUse', convId, { draftId, op: 'discard' })
  return { ok: a.ok }
}
