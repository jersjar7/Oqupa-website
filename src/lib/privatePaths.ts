// NEG-05 — addresses that are keys. An owner report lives at
// oqupa.com/informe/<reportId>, and that id is all anyone needs to read it
// (platform spec 04 §4.1). So the address must never leave the browser: not to
// Google Analytics or Meta (both record the page address), and not into the
// attribution a later published listing carries.

const PRIVATE = /^\/informe\/[^/]+/

/** True on a page whose address is a key. */
export function isPrivatePath(pathname: string): boolean {
  return PRIVATE.test(pathname)
}

/** The address with the key taken out: '/informe/<id>' → '/informe'. */
export function redactPrivatePath(pathname: string): string {
  return isPrivatePath(pathname) ? '/informe' : pathname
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
