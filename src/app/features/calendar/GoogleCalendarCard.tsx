import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, Modal } from '@/app/components/ui'
import DialogActions from '@/app/components/ui/DialogActions'
import { FOCUS_RING } from '@/app/components/ui/states'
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
      className={`mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 font-sans text-button font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 lg:inline-flex lg:w-auto lg:px-[22px] ${FOCUS_RING}`}
    >
      <GoogleMark />
      {label}
    </button>
  )

  const disconnectButton = (
    <Button variant="text" className="mt-2 w-full" onClick={() => setConfirming(true)} disabled={busy}>
      Desconectar
    </Button>
  )

  let body
  if (status.state === 'connected') {
    body = (
      <>
        {outcome?.kind === 'conectado' && <p className="mt-3 text-sm font-medium text-success">Google Calendar conectado.</p>}
        <p className="mt-3 break-all text-base text-text-primary">{status.email}</p>
        <p className="mt-2 text-sm text-text-secondary">{CALENDAR_NAME_LINE}</p>
        {disconnectButton}
      </>
    )
  } else if (status.state === 'missing_permission') {
    body = (
      <>
        <p className="mt-3 font-serif text-[22px] font-normal text-text-primary">Falta un permiso</p>
        <p className="mt-1 text-sm text-text-secondary">Marca las dos casillas en Google.</p>
        {status.canConnect && googleButton('Volver a Google')}
      </>
    )
  } else if (status.state === 'needs_reconnect') {
    body = (
      <>
        <p className="mt-3 font-serif text-[22px] font-normal text-text-primary">Sin acceso</p>
        <p className="mt-1 text-sm text-text-secondary">
          Oqupa ya no puede ver tu Google Calendar{status.email ? ` (${status.email})` : ''}.
        </p>
        {status.canConnect && googleButton('Conectar de nuevo')}
        {disconnectButton}
      </>
    )
  } else {
    body = (
      <>
        {outcome?.kind === 'cancelado' && <p className="mt-3 text-sm text-text-secondary">No se conectó Google Calendar.</p>}
        <p className="mt-3 text-sm text-text-secondary">
          Así no ofrecemos visitas cuando estás ocupado, y cada visita aparece en tu calendario.
        </p>
        {googleButton('Continuar con Google')}
        <p className="mt-2 text-center text-sm text-text-secondary lg:text-left">En Google, marca las dos casillas.</p>
      </>
    )
  }

  return (
    <div id="calendario" ref={ref}>
      <Card>
        <h2 className="text-sm font-medium uppercase text-text-primary">Google Calendar</h2>
        {body}
        {error && <p className="mt-3 text-sm text-error" role="alert">{error}</p>}
      </Card>
      <Modal isOpen={confirming} onClose={() => { if (!busy) setConfirming(false) }} title="Desconectar Google Calendar">
        <p className="text-sm text-text-secondary">
          {status.state === 'needs_reconnect'
            ? 'Oqupa ya no tiene acceso: el calendario «Visitas de Oqupa» queda en tu Google Calendar y puedes borrarlo allí. Tus visitas siguen en Oqupa.'
            : 'Borraremos el calendario «Visitas de Oqupa» de tu Google Calendar. Tus visitas siguen en Oqupa.'}
        </p>
        <DialogActions>
          <Button variant="text" onClick={() => setConfirming(false)} disabled={busy}>Cancelar</Button>
          <Button variant="danger" onClick={disconnect} isLoading={busy}>Desconectar</Button>
        </DialogActions>
      </Modal>
    </div>
  )
}

/** The sign-in screen's Google mark; follows the label colour. */
function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M21.35 11.1H12v2.9h5.35c-.25 1.4-1.6 4.1-5.35 4.1a6.1 6.1 0 1 1 0-12.2c1.75 0 2.9.75 3.55 1.4l2.4-2.3A9.6 9.6 0 0 0 12 2.4a9.6 9.6 0 1 0 0 19.2c5.55 0 9.2-3.9 9.2-9.4 0-.6-.05-1.05-.15-1.1z" />
    </svg>
  )
}
