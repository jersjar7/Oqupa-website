// DISC-12 — Escríbenos talks to DISC-08s's door (oqupa/functions
// lib/support-messages.js): getUploadUrl's `support` category for up to 3
// photos, then sendSupportMessage. Both answer 'off' while the server's
// `supportMessages` switch is off. Never throws: every outcome comes back as a
// value the window can show in Spanish. Firebase is imported lazily so tests
// can mock this module whole.
import { WORDS } from './helpModel'

export type SendResult = { status: 'sent' } | { status: 'refused'; code: string; message: string }

const DEVICE_KEY = 'oqupa.supportDevice'
let memoryDevice: string | null = null

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

/** One id per message: a retry of the same message is answered 'sent' once. */
export function newRequestId(): string {
  return randomId().replace(/[^A-Za-z0-9_-]/g, '')
}

/**
 * A random id for this browser, the guest's "caller" in the server's rate
 * limits (it stores only a hash). Kept in localStorage; memory when blocked.
 */
export function deviceId(): string {
  try {
    const kept = localStorage.getItem(DEVICE_KEY)
    if (kept && /^[A-Za-z0-9._-]{8,128}$/.test(kept)) return kept
    const id = `web-${newRequestId()}`
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    memoryDevice ??= `web-${newRequestId()}`
    return memoryDevice
  }
}

/** Reads a door's answer; anything unexpected is the general failure line. */
export function readRefusal(data: unknown): SendResult {
  const d = (data ?? {}) as Record<string, unknown>
  if (d.status === 'sent') return { status: 'sent' }
  const r = d.refusal && typeof d.refusal === 'object' ? (d.refusal as Record<string, unknown>) : null
  if (d.status === 'refused' && r) {
    const code = typeof r.code === 'string' ? r.code : 'invalid'
    const message = typeof r.message === 'string' && r.message.trim() ? r.message : WORDS.failed
    return { status: 'refused', code, message }
  }
  return { status: 'refused', code: 'internal', message: WORDS.failed }
}

async function callable(name: string) {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
  return httpsCallable(functions, name)
}

/** Uploads the photos; their object keys, or a refusal. */
export async function uploadPhotos(files: File[]): Promise<{ status: 'ok'; keys: string[] } | Extract<SendResult, { status: 'refused' }>> {
  if (!files.length) return { status: 'ok', keys: [] }
  try {
    const call = await callable('getUploadUrl')
    const res = await call({
      category: 'support',
      deviceId: deviceId(),
      files: files.map((f) => ({ contentType: f.type, size: f.size })),
    })
    const d = (res.data ?? {}) as { status?: string; uploads?: { uploadUrl: string; objectKey: string }[] }
    if (d.status !== 'ok' || !Array.isArray(d.uploads) || d.uploads.length !== files.length) {
      const r = readRefusal(res.data)
      return r.status === 'refused' ? r : { status: 'refused', code: 'internal', message: WORDS.failed }
    }
    const uploads = d.uploads
    await Promise.all(uploads.map(async (u, i) => {
      // The type and Cache-Control are signed into the URL: send exactly those.
      const put = await fetch(u.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': files[i]!.type, 'Cache-Control': 'no-store' },
        body: files[i]!,
      })
      if (!put.ok) throw new Error(`upload ${put.status}`)
    }))
    return { status: 'ok', keys: uploads.map((u) => u.objectKey) }
  } catch {
    return {
      status: 'refused',
      code: 'attachment_invalid',
      message: 'No pudimos subir tus fotos. Vuelve a intentarlo, o envía el mensaje sin fotos.',
    }
  }
}

export interface SupportMessage {
  topic: string
  message: string
  /** Only for a guest, or an account with no address. */
  email?: string
  attachments: string[]
  requestId: string
}

export async function sendSupportMessage(m: SupportMessage): Promise<SendResult> {
  try {
    const call = await callable('sendSupportMessage')
    const res = await call({
      topic: m.topic,
      message: m.message,
      ...(m.email ? { email: m.email.trim() } : {}),
      attachments: m.attachments,
      requestId: m.requestId,
      deviceId: deviceId(),
      // The team's email says where it came from (the server keeps the version only).
      app: { version: 'web' },
    })
    return readRefusal(res.data)
  } catch {
    // The server's `internal` carries this same line; a network failure too.
    return { status: 'refused', code: 'internal', message: WORDS.failed }
  }
}
