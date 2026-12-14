// WA-01 — connecting the asesor's WhatsApp Business number (coexistence)
// through Meta's Embedded Signup. Speaks only to the `whatsappOnboard`
// callable (oqupa/functions/lib/whatsapp-onboard.js), always about the
// signed-in account:
//
//   status                     → {available, state, phoneDisplay, launch}
//   finish {code, wabaId?, phoneNumberId?, businessId?}
//                              → {result: 'connected' | 'pending' | 'not_business_app' | 'other_account' | 'failed', phoneDisplay?}
//   disconnect                 → {result: 'disconnected' | 'already'} (IA-12, her own)
//   report {outcome: 'cancel' | 'error', step?, errorCode?}
//                              → {result: 'cancelled' | 'whatsapp_normal' | 'app_outdated' | 'not_eligible' | 'in_use' | 'failed'}
//
// Meta's flow runs in a popup opened by Meta's JavaScript SDK; the page only
// learns finish, cancel or error, from the session messages Meta posts to it.
// Meta's own message text is never shown or sent: only its error code.
import { getFunctions, httpsCallable } from 'firebase/functions'

export type ConnState = 'not_connected' | 'pending' | 'connected'

export interface Launch {
  appId: string
  configId: string
  sdkVersion: string
  extras: Record<string, unknown>
}

export interface Status {
  available: boolean
  state: ConnState
  phoneDisplay: string | null
  launch: Launch | null
}

export type Result =
  | 'connected' | 'pending' | 'not_business_app' | 'other_account'
  | 'cancelled' | 'whatsapp_normal' | 'app_outdated' | 'not_eligible' | 'in_use' | 'failed'

const FINISH_RESULTS: Result[] = ['connected', 'pending', 'not_business_app', 'other_account', 'failed']
const REPORT_RESULTS: Result[] = ['cancelled', 'whatsapp_normal', 'app_outdated', 'not_eligible', 'in_use', 'failed']

export type SessionMessage =
  | { kind: 'finish'; wabaId?: string; phoneNumberId?: string; businessId?: string }
  | { kind: 'cancel'; step?: string }
  | { kind: 'error'; errorCode?: number }

const DIGITS = /^\d{1,32}$/
const digits = (v: unknown) => (typeof v === 'string' && DIGITS.test(v) ? v : undefined)

function fromFacebook(origin: string): boolean {
  try {
    const u = new URL(origin)
    return u.protocol === 'https:' && (u.hostname === 'facebook.com' || u.hostname.endsWith('.facebook.com'))
  } catch {
    return false
  }
}

/** One of Meta's Embedded Signup session messages, or null for anything else. */
export function parseSessionMessage(event: MessageEvent): SessionMessage | null {
  if (!fromFacebook(event.origin)) return null
  let payload: unknown
  try {
    payload = typeof event.data === 'string' ? JSON.parse(event.data) : null
  } catch {
    return null
  }
  if (!payload || typeof payload !== 'object') return null
  const p = payload as { type?: unknown; event?: unknown; data?: Record<string, unknown> }
  if (p.type !== 'WA_EMBEDDED_SIGNUP' || typeof p.event !== 'string') return null
  const data = p.data && typeof p.data === 'object' ? p.data : {}
  if (p.event === 'FINISH' || p.event.startsWith('FINISH_')) {
    return {
      kind: 'finish',
      wabaId: digits(data.waba_id),
      phoneNumberId: digits(data.phone_number_id),
      businessId: digits(data.business_id),
    }
  }
  // An error comes as ERROR, or (older versions) as CANCEL carrying an error code.
  const rawCode = data.error_code
  const code = typeof rawCode === 'number' ? rawCode : typeof rawCode === 'string' && /^\d{1,12}$/.test(rawCode) ? Number(rawCode) : undefined
  if (p.event === 'ERROR' || code !== undefined) return { kind: 'error', errorCode: code }
  if (p.event === 'CANCEL') {
    const step = typeof data.current_step === 'string' ? data.current_step : undefined
    return { kind: 'cancel', step }
  }
  return null
}

function callable<T>() {
  return httpsCallable<Record<string, unknown>, T>(getFunctions(undefined, 'southamerica-east1'), 'whatsappOnboard')
}

/** The connection and what the page may launch; null when the server cannot be reached. */
export async function loadStatus(): Promise<Status | null> {
  try {
    const r = await callable<Status>()({ action: 'status' })
    const d = r.data
    if (!d || typeof d.available !== 'boolean') return null
    return {
      available: d.available,
      state: d.state === 'connected' || d.state === 'pending' ? d.state : 'not_connected',
      phoneDisplay: typeof d.phoneDisplay === 'string' ? d.phoneDisplay : null,
      launch: d.launch ?? null,
    }
  } catch {
    return null
  }
}

export async function finishConnect(args: {
  code: string
  wabaId?: string
  phoneNumberId?: string
  businessId?: string
}): Promise<{ result: Result; phoneDisplay?: string | null }> {
  const body: Record<string, unknown> = { action: 'finish', code: args.code }
  if (args.wabaId) body.wabaId = args.wabaId
  if (args.phoneNumberId) body.phoneNumberId = args.phoneNumberId
  if (args.businessId) body.businessId = args.businessId
  try {
    const r = await callable<{ result: Result; phoneDisplay?: string | null }>()(body)
    const result = r.data && FINISH_RESULTS.includes(r.data.result) ? r.data.result : 'failed'
    return result === 'connected' || result === 'pending'
      ? { result, phoneDisplay: r.data.phoneDisplay ?? null }
      : { result }
  } catch {
    return { result: 'failed' }
  }
}

export async function reportAttempt(args: { outcome: 'cancel' | 'error'; step?: string; errorCode?: number }): Promise<Result> {
  const fallback: Result = args.outcome === 'cancel' ? 'cancelled' : 'failed'
  const body: Record<string, unknown> = { action: 'report', outcome: args.outcome }
  if (args.step) body.step = args.step
  if (args.errorCode !== undefined) body.errorCode = args.errorCode
  try {
    const r = await callable<{ result: Result }>()(body)
    return r.data && REPORT_RESULTS.includes(r.data.result) ? r.data.result : fallback
  } catch {
    return fallback
  }
}

/**
 * IA-12 — she disconnects HER OWN WhatsApp Business (ASI-08's server action,
 * always about the signed-in account: the request carries no uid). Never
 * another asesor's: each connects and disconnects his own number.
 */
export async function disconnectWhatsapp(): Promise<'disconnected' | 'already' | 'failed'> {
  try {
    const r = await callable<{ result?: string }>()({ action: 'disconnect' })
    const res = r.data && r.data.result
    return res === 'disconnected' || res === 'already' ? res : 'failed'
  } catch {
    return 'failed'
  }
}

// ---------------------------------------------------------------------------
// Meta's JavaScript SDK — loaded only on this page, only when the connection
// is offered. No cookies, no XFBML, no app events.
// ---------------------------------------------------------------------------

export const SDK_SRC = 'https://connect.facebook.net/en_US/sdk.js'

interface FbLoginResponse {
  authResponse?: { code?: string } | null
  status?: string
}

export interface FbSdk {
  init(opts: Record<string, unknown>): void
  login(cb: (r: FbLoginResponse) => void, opts: Record<string, unknown>): void
}

declare global {
  interface Window {
    FB?: FbSdk
    fbAsyncInit?: () => void
  }
}

let sdkPromise: Promise<boolean> | null = null

export function _resetSdkForTests() {
  sdkPromise = null
  delete window.FB
  delete window.fbAsyncInit
}

export function loadMetaSdk(appId: string, version: string): Promise<boolean> {
  if (sdkPromise) return sdkPromise
  sdkPromise = new Promise<boolean>((resolve) => {
    window.fbAsyncInit = () => {
      try {
        window.FB!.init({ appId, version, cookie: false, xfbml: false, autoLogAppEvents: false })
        resolve(true)
      } catch {
        resolve(false)
      }
    }
    const s = document.createElement('script')
    s.src = SDK_SRC
    s.async = true
    s.defer = true
    s.crossOrigin = 'anonymous'
    s.addEventListener('error', () => {
      sdkPromise = null
      resolve(false)
    })
    document.head.appendChild(s)
  })
  return sdkPromise
}

/**
 * Opens Meta's Embedded Signup. Must run inside the click (popup blockers).
 * Resolves when Meta's window closes: the code (if he finished) and the last
 * session message Meta posted.
 */
export function openEmbeddedSignup(launch: Launch): Promise<{ code: string | null; session: SessionMessage | null }> {
  return new Promise((resolve) => {
    let session: SessionMessage | null = null
    const onMessage = (e: MessageEvent) => {
      const m = parseSessionMessage(e)
      if (m) session = m
    }
    window.addEventListener('message', onMessage)
    const done = (code: string | null) => {
      // The finish message can trail the login callback by a moment.
      const wait = code && (!session || session.kind !== 'finish') ? 1500 : 0
      setTimeout(() => {
        window.removeEventListener('message', onMessage)
        resolve({ code, session })
      }, wait)
    }
    try {
      window.FB!.login(
        (r) => done(r && r.authResponse && typeof r.authResponse.code === 'string' ? r.authResponse.code : null),
        {
          config_id: launch.configId,
          response_type: 'code',
          override_default_response_type: true,
          extras: launch.extras,
        },
      )
    } catch {
      window.removeEventListener('message', onMessage)
      resolve({ code: null, session: { kind: 'error' } })
    }
  })
}
