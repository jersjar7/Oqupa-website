import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { takeCalendarReturn, type CalendarReturn } from '@/lib/privatePaths'
import { completeCalendarConnect, GENERIC_ERROR } from './calendarService'
import { takeCalendarReturnTo } from './calendarReturnTo'

/** What Mi perfil's Google Calendar card shows after Google (navigation state, never the address). */
export type CalendarOutcome =
  | { kind: 'conectado' | 'falta-permiso' | 'cancelado' }
  | { kind: 'error'; message: string }

/** States already sent from this tab: React's double effect in development, a re-render, a back button. */
const sent = new Set<string>()

const MAX_STATE = 128
const MAX_CODE = 2048
const MAX_ERROR = 64

/** Google's answer: taken from the address at start-up (main.tsx), or still in it when start-up did not run (tests). */
function answerOf(params: URLSearchParams): CalendarReturn | null {
  const taken = takeCalendarReturn()
  if (taken) return taken
  if (!params.has('state')) return null
  return {
    state: params.get('state') ?? '',
    ...(params.has('code') ? { code: params.get('code') ?? '' } : {}),
    ...(params.has('error') ? { error: params.get('error') ?? '' } : {}),
  }
}

/**
 * /app/calendario — where Google sends the browser back (LEAD-05, 04 §3.7.3).
 * Signed in (AuthGuard), so the server binds Google's answer to this person.
 * Sends `state` and `code` (or `error`) once, then opens Mi perfil on the
 * Google Calendar card (or la asistente's set-up, when it began there). The address never keeps the code (main.tsx strips it).
 */
export default function CalendarReturnPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user } = useAuthStore()
  const started = useRef(false)

  useEffect(() => {
    if (!user || started.current) return
    started.current = true
    const answer = answerOf(params)
    // Mi perfil's card, or la asistente's set-up when it began there (ASI-11).
    const to = takeCalendarReturnTo()
    const done = (outcome: CalendarOutcome) => navigate(to, { replace: true, state: { calendar: outcome } })
    window.history.replaceState(window.history.state, '', '/app/calendario')
    const { state = '', code, error } = answer ?? {}
    const usable = state && state.length <= MAX_STATE
      && ((code && !error && code.length <= MAX_CODE) || (error && !code && error.length <= MAX_ERROR))
    if (!usable || sent.has(state)) {
      done({ kind: 'error', message: GENERIC_ERROR })
      return
    }
    sent.add(state)
    void completeCalendarConnect(user.id, code ? { state, code } : { state, error }).then((out) => {
      done(out.ok ? { kind: out.result } : { kind: 'error', message: out.message })
    })
  }, [user, params, navigate])

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4" role="status">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" aria-hidden="true" />
      <p className="text-base text-text-secondary">Conectando Google Calendar…</p>
    </div>
  )
}
