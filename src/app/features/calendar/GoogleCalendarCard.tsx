import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, Modal } from '@/app/components/ui'
import DialogActions from '@/app/components/ui/DialogActions'
import { FOCUS_RING } from '@/app/components/ui/states'
import { CalendarDays, CircleCheck } from 'lucide-react'
import {
  disconnectCalendar, getCalendarStatus, startCalendarConnect, type CalendarStatus,
} from './calendarService'
import type { CalendarOutcome } from './CalendarReturnPage'
import { PROFILE_RETURN, rememberCalendarReturn } from './calendarReturnTo'

export const CALENDAR_NAME_LINE = 'Las visitas aparecen en un calendario nuevo, «Visitas de Oqupa», dentro de tu Google Calendar.'

/**
 * Mi perfil's "Google Calendar" card (LEAD-05, 04 §3.7.9). Shown only when
 * calendar.status answers — with the switch off for him, or before the
 * console set-up, the server refuses and there is no card at all. Four
 * states: not connected, connected, Falta un permiso, Sin acceso; and the
 * result after Google, carried in navigation state by /app/calendario.
 */
export default function GoogleCalendarCard({ uid }: { uid: string }) {
  const location = useLocation()
  const outcome = (location.state as { calendar?: CalendarOutcome } | null)?.calendar ?? null
  const [status, setStatus] = useState<CalendarStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(outcome?.kind === 'error' ? outcome.message : null)
  const [confirming, setConfirming] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    void getCalendarStatus(uid).then((s) => { if (live) setStatus(s) })
    return () => { live = false }
  }, [uid])

  useEffect(() => {
    if (status && location.hash === '#calendario') ref.current?.scrollIntoView?.({ block: 'center' })
  }, [status, location.hash])

  if (!status) return null

  async function goToGoogle() {
    if (busy) return
    setBusy(true)
    setError(null)
    const out = await startCalendarConnect(uid)
    if (out.ok) {
      rememberCalendarReturn(PROFILE_RETURN)
      window.location.assign(out.url)
      return
    }
    setError(out.message)
    setBusy(false)
  }

  async function disconnect() {
    if (busy) return
    setBusy(true)
    setError(null)
    const out = await disconnectCalendar(uid)
    setBusy(false)
    setConfirming(false)
    if (!out.ok) {
      setError(out.message)
      return
    }
    setStatus(await getCalendarStatus(uid))
  }

  const googleButton = (label: string) => (
    <button
      type="button"
      onClick={goToGoogle}
      disabled={busy}
      className={`flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-white px-4 font-sans text-button font-bold uppercase tracking-[1px] text-ink inset-ring-[1.5px] inset-ring-separator transition-colors hover:bg-cream-strong disabled:cursor-not-allowed disabled:opacity-60 lg:inline-flex lg:w-auto lg:px-[22px] ${FOCUS_RING}`}
    >
      <GoogleMark />
      {label}
    </button>
  )

  // Drawn as a red text link (w-profile-calendar), not a button-weight action.
  const disconnectButton = (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      disabled={busy}
      className={`min-h-11 self-start rounded font-sans text-base font-medium text-error-strong hover:underline disabled:opacity-60 ${FOCUS_RING}`}
    >
      Desconectar
    </button>
  )

  let body
  if (status.state === 'connected') {
    body = (
      <>
        {outcome?.kind === 'conectado' && <p className="mt-3 text-base font-medium text-secondary">Google Calendar conectado.</p>}
        <p className="mt-3 flex items-center gap-2">
          <CircleCheck data-icon="connected" aria-hidden="true" className="h-5 w-5 flex-none text-secondary" strokeWidth={1.75} />
          <span className="min-w-0 break-all font-sans text-base font-medium text-ink">{status.email}</span>
        </p>
        <p className="mt-2 text-base text-ink">{CALENDAR_NAME_LINE}</p>
        <div className="mt-2 flex">{disconnectButton}</div>
      </>
    )
  } else if (status.state === 'missing_permission') {
    body = (
      <>
        <p className="mt-3 font-serif text-[22px] font-normal text-ink">Falta un permiso</p>
        <p className="mt-1 text-base text-ink">Marca las dos casillas en Google.</p>
        {status.canConnect && <div className="mt-4">{googleButton('Volver a Google')}</div>}
      </>
    )
  } else if (status.state === 'needs_reconnect') {
    body = (
      <>
        <p className="mt-3 font-serif text-[22px] font-normal text-ink">Sin acceso</p>
        <p className="mt-1 break-words text-base text-ink">
          Oqupa ya no puede ver tu Google Calendar{status.email ? ` (${status.email})` : ''}.
        </p>
        <div className="mt-4 flex flex-col items-stretch gap-2 lg:flex-row lg:items-center lg:gap-6">
          {status.canConnect && googleButton('Conectar de nuevo')}
          {disconnectButton}
        </div>
      </>
    )
  } else {
    body = (
      <>
        {outcome?.kind === 'cancelado' && <p className="mt-3 text-[15px] text-ink-secondary">No se conectó Google Calendar.</p>}
        <p className="mt-3 text-base text-ink">
          Así no ofrecemos visitas cuando estás ocupado, y cada visita aparece en tu calendario.
        </p>
        <div className="mt-4">{googleButton('Continuar con Google')}</div>
        <p className="mt-3 text-center text-[15px] text-ink-secondary lg:text-left">En Google, marca las dos casillas.</p>
      </>
    )
  }

  return (
    <div id="calendario" ref={ref}>
      <Card>
        <h2 className="flex items-center gap-2.5 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">
          <CalendarDays data-icon="calendar" aria-hidden="true" className="h-5 w-5 text-secondary" strokeWidth={1.75} />
          Google Calendar
        </h2>
        {body}
        {error && <p className="mt-3 text-base text-error-strong" role="alert">{error}</p>}
      </Card>
      <Modal isOpen={confirming} onClose={() => { if (!busy) setConfirming(false) }} title="Desconectar Google Calendar">
        <p className="text-base text-ink-secondary">
          {status.state === 'needs_reconnect'
            ? 'Oqupa ya no tiene acceso: el calendario «Visitas de Oqupa» queda en tu Google Calendar y puedes borrarlo allí. Tus visitas siguen en Oqupa.'
            : 'Borraremos el calendario «Visitas de Oqupa» de tu Google Calendar. Tus visitas siguen en Oqupa.'}
        </p>
        <DialogActions>
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>Cancelar</Button>
          <Button variant="destructive" onClick={disconnect} isLoading={busy}>Desconectar</Button>
        </DialogActions>
      </Modal>
    </div>
  )
}

/** Google's mark in its colours, as on the sign-in's CONTINUAR CON GOOGLE. */
function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
