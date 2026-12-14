// ASI-11 step 2 — Google Calendar (LEAD-05): Google's own consent page in
// this tab; Google returns to /app/calendario, which sends the answer and
// opens the set-up again here, with what happened. «No uso Google Calendar»
// is remembered in this browser and can be undone.
import { useState } from 'react'
import { FOCUS_RING } from '@/app/components/ui/states'
import { startCalendarConnect } from '@/app/features/calendar/calendarService'
import { rememberCalendarReturn, SETUP_RETURN } from '@/app/features/calendar/calendarReturnTo'
import type { CalendarOutcome } from '@/app/features/calendar/CalendarReturnPage'
import type { CalendarLink } from '../setupProgress'
import { COPY } from '../setupWords'
import { Heading, Lead, StatusCard } from './parts'

/** The sign-in screen's Google mark; follows the label colour. */
function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M21.35 11.1H12v2.9h5.35c-.25 1.4-1.6 4.1-5.35 4.1a6.1 6.1 0 1 1 0-12.2c1.75 0 2.9.75 3.55 1.4l2.4-2.3A9.6 9.6 0 0 0 12 2.4a9.6 9.6 0 1 0 0 19.2c5.55 0 9.2-3.9 9.2-9.4 0-.6-.05-1.05-.15-1.1z" />
    </svg>
  )
}

const LINK = `inline-flex h-10 cursor-pointer items-center rounded-full px-1 font-sans text-[15px] font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`

export default function CalendarStep({ uid, link, outcome, skipped, onSkip, onUnskip }: {
  uid: string
  link: CalendarLink
  /** What Google's return said, when he just came back. */
  outcome: CalendarOutcome | null
  skipped: boolean
  onSkip: () => void
  onUnskip: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const goToGoogle = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const out = await startCalendarConnect(uid)
    if (out.ok) {
      rememberCalendarReturn(SETUP_RETURN)
      window.location.assign(out.url)
      return
    }
    setError(COPY.calStartFailed)
    setBusy(false)
  }

  const googleButton = (label: string) => (
    <button
      type="button"
      onClick={() => void goToGoogle()}
      disabled={busy}
      aria-busy={busy || undefined}
      className={`flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-secondary px-6 font-sans text-[15px] font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex sm:w-auto ${FOCUS_RING}`}
    >
      <GoogleMark />
      {label}
    </button>
  )

  if (link.state === 'connected') {
    return (
      <>
        <Heading>{COPY.calTitle}</Heading>
        <StatusCard ok title={COPY.calConnected} line={link.email} />
        <p className="mt-4 max-w-[560px] font-sans text-base leading-6 text-ink">{COPY.calOkLine}</p>
      </>
    )
  }

  if (skipped) {
    return (
      <>
        <Heading>{COPY.calNoneTitle}</Heading>
        <Lead>{COPY.calNoneBody}</Lead>
        <button type="button" onClick={onUnskip} className={`mt-4 -ml-1 ${LINK}`}>{COPY.calConnectAfterAll}</button>
      </>
    )
  }

  // Missing a box: the server's word, or Google's answer just now.
  const missing = link.state === 'missing_permission' || outcome?.kind === 'falta-permiso'
  const failed = !missing && (link.state === 'needs_reconnect' || outcome?.kind === 'cancelado' || outcome?.kind === 'error')

  return (
    <>
      <Heading>{COPY.calTitle}</Heading>
      <Lead>{COPY.calBody}</Lead>
      {missing && <StatusCard ok={false} title={COPY.calMissing} line={COPY.calMissingLine} />}
      {failed && <StatusCard ok={false} title={COPY.calFailed} line={COPY.calFailedLine} />}
      <p className="mt-6 max-w-[560px] font-sans text-[15px] leading-5 text-ink-secondary">{/* The alert already says to tick both boxes: no second line saying it. */}{missing ? COPY.calLeaves : `${COPY.calTickBoth} ${COPY.calLeaves}`}</p>
      {/* As step 1: the main button, then its quiet alternative (centred under it on a phone, beside it on a computer). */}
      <div className="mt-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-4">
        {googleButton(missing || failed ? COPY.calBackToGoogle : COPY.calButton)}
        <button type="button" onClick={onSkip} className={`justify-center ${LINK}`}>{COPY.calNo}</button>
      </div>
      {error && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{error}</p>}
    </>
  )
}
