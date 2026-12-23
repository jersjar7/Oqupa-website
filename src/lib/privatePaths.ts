// NEG-05 — addresses that are keys. An owner report lives at
// oqupa.com/informe/<reportId>, and that id is all anyone needs to read it
// (platform spec 04 §4.1). So the address must never leave the browser: not to
// Google Analytics or Meta (both record the page address), and not into the
// attribution a later published listing carries.

// ACC-05: an invitation link (/invitacion/<token>) is a key too: with it, a
// signed-in person can read whose invitation it is.
const PRIVATE = /^\/(informe|invitacion|autorizacion)\/[^/]+/

/** True on a page whose address is a key. */
export function isPrivatePath(pathname: string): boolean {
  return PRIVATE.test(pathname)
}

/** The address with the key taken out: '/informe/<id>' → '/informe', '/invitacion/<token>' → '/invitacion'. */
export function redactPrivatePath(pathname: string): string {
  const m = PRIVATE.exec(pathname)
  return m ? `/${m[1]}` : pathname
}

/**
 * The '#…' an owner report link arrived with, removed from the address bar at
 * start-up (main.tsx), before the page's own code has downloaded — so a link
 * copied from the address bar on a slow phone never carries the sender's key.
 */
let reportFragment: string | null = null

export function stripReportFragment(
  win: Pick<Window, 'location' | 'history'> = window,
): void {
  try {
    if (!isPrivatePath(win.location.pathname) || !win.location.hash) return
    reportFragment = win.location.hash
    win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search)
  } catch {
    /* the page strips it itself once it loads */
  }
}

/** The fragment taken at start-up, once; null when there was none. */
export function takeReportFragment(): string | null {
  const f = reportFragment
  reportFragment = null
  return f
}

/**
 * LEAD-05 — Google sends the browser back to /app/calendario?state&code (or
 * &error). The code must never reach analytics (both record the page
 * address), the attribution or the history: it is taken out of the address
 * bar at start-up (main.tsx), before anything else runs, and kept here until
 * the signed-in page sends it to the server once.
 */
export interface CalendarReturn {
  state: string
  code?: string
  error?: string
}
let calendarReturn: CalendarReturn | null = null

export function stripCalendarReturn(
  win: Pick<Window, 'location' | 'history'> = window,
): void {
  try {
    if (win.location.pathname !== '/app/calendario' || !win.location.search) return
    const q = new URLSearchParams(win.location.search)
    const code = q.get('code')
    const error = q.get('error')
    calendarReturn = {
      state: q.get('state') ?? '',
      ...(code !== null ? { code } : {}),
      ...(error !== null ? { error } : {}),
    }
    win.history.replaceState(win.history.state, '', win.location.pathname)
  } catch {
    /* the page drops it itself once it loads */
  }
}

/** What Google put in the address, once; null when there was none. */
export function takeCalendarReturn(): CalendarReturn | null {
  const r = calendarReturn
  calendarReturn = null
  return r
}

/**
 * AI-00 — Claude or ChatGPT sends the browser to /app/conectar-ia?req=<id>.
 * For 30 minutes that id lets anyone answer the request, so it is a key: it
 * leaves the address bar at start-up (main.tsx), before analytics, the
 * attribution or the history can keep it (hostile review R1-6). It is kept in
 * this browser (localStorage, so the e-mail confirmation's new tab finds it,
 * R2-3) for the 30 minutes the server honours it, and dropped once answered.
 */
const AI_CONNECT_KEY = 'oqupa.aiConnectReq'
const AI_CONNECT_LIFE_MS = 30 * 60 * 1000
let aiConnectMemory: string | null = null

export function stripAiConnectRequest(
  win: Pick<Window, 'location' | 'history'> = window,
): void {
  try {
    if (win.location.pathname.toLowerCase() !== '/app/conectar-ia' || !win.location.search) return
    const req = new URLSearchParams(win.location.search).get('req')
    win.history.replaceState(win.history.state, '', win.location.pathname)
    if (req) rememberAiConnectRequest(req)
  } catch {
    /* the page strips it itself once it loads */
  }
}

export function rememberAiConnectRequest(req: string): void {
  aiConnectMemory = req
  try {
    localStorage.setItem(AI_CONNECT_KEY, JSON.stringify({ req, until: Date.now() + AI_CONNECT_LIFE_MS }))
  } catch {
    // Storage blocked: this page still knows until it reloads.
  }
}

/** The request this browser is answering, or null. Read as often as needed. */
export function aiConnectRequest(): string | null {
  if (aiConnectMemory) return aiConnectMemory
  try {
    const raw = localStorage.getItem(AI_CONNECT_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as { req?: unknown; until?: unknown }
    if (typeof v.req === 'string' && typeof v.until === 'number' && v.until > Date.now()) return v.req
    localStorage.removeItem(AI_CONNECT_KEY)
    return null
  } catch {
    return null
  }
}

export function clearAiConnectRequest(): void {
  aiConnectMemory = null
  try {
    localStorage.removeItem(AI_CONNECT_KEY)
  } catch {
    /* nothing kept */
  }
}
