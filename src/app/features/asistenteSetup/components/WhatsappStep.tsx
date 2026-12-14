// ASI-11 step 1 — WhatsApp Business through Meta (WA-01's server and Meta's
// Embedded Signup), on this page: a computer can show Meta's window and its
// QR, which he scans with WhatsApp Business on his phone. While Meta's window
// is open the page only waits; Meta then says finished, cancelled or error
// (board b-ai-qr). No skip once offered: she only answers on WhatsApp.
import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button, Modal } from '@/app/components/ui'
import DialogActions from '@/app/components/ui/DialogActions'
import { FOCUS_RING } from '@/app/components/ui/states'
import { COPY as CONNECT_COPY, RESULT_COPY } from '@/app/features/whatsapp/WhatsAppConnectPage'
import {
  finishConnect, loadMetaSdk, openEmbeddedSignup, reportAttempt, type Launch, type Result,
} from '@/app/features/whatsapp/whatsappService'
import type { WhatsappLink } from '../setupProgress'
import { COPY, maskPhone, storeLink } from '../setupWords'
import { Heading, Lead, StatusCard } from './parts'

type Phase = { kind: 'idle' } | { kind: 'working' } | { kind: 'failed'; result: Result }

/** A failure's two lines: ours for a cancel or an unknown error, WA-01's for the rest. */
export function failureCopy(result: Result): { title: string; line: string } {
  if (result === 'whatsapp_normal') return { title: COPY.waNormalError, line: COPY.waNormalErrorLine }
  if (result === 'cancelled' || result === 'failed') return { title: COPY.waFailed, line: COPY.waFailedLine }
  const c = RESULT_COPY[result]
  return { title: c.title, line: c.line }
}

export default function WhatsappStep({ link, launch, readFailed, onConnected, onRetryRead }: {
  link: WhatsappLink
  /** Meta's launch settings from the server; null when its status could not be read. */
  launch: Launch | null
  readFailed: boolean
  /** Meta finished and the server says connected or pending: his number, as the server shows it. */
  onConnected: (phoneDisplay: string | null) => void
  onRetryRead: () => void
}) {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [sdk, setSdk] = useState<'loading' | 'ready' | 'blocked'>('loading')
  const [personal, setPersonal] = useState(false)

  // Meta's SDK only once the connection is offered (FB.login must run inside the click).
  useEffect(() => {
    if (!launch || link.connected) return
    let live = true
    void loadMetaSdk(launch.appId, launch.sdkVersion).then((ok) => { if (live) setSdk(ok ? 'ready' : 'blocked') })
    return () => { live = false }
  }, [launch, link.connected])

  const connect = async (l: Launch) => {
    const opened = openEmbeddedSignup(l) // inside the click: popup blockers
    setPhase({ kind: 'working' })
    const { code, session } = await opened
    if (code) {
      const hints = session && session.kind === 'finish' ? session : {}
      const out = await finishConnect({ code, ...hints })
      if (out.result === 'connected' || out.result === 'pending') {
        setPhase({ kind: 'idle' })
        onConnected(out.phoneDisplay ?? null)
        return
      }
      setPhase({ kind: 'failed', result: out.result })
      return
    }
    const result = session && session.kind === 'error'
      ? await reportAttempt({ outcome: 'error', errorCode: session.errorCode })
      : await reportAttempt({ outcome: 'cancel', step: session && session.kind === 'cancel' ? session.step : undefined })
    setPhase({ kind: 'failed', result })
  }

  if (link.connected) {
    return (
      <>
        <Heading>{COPY.waTitle}</Heading>
        <StatusCard ok title={COPY.waConnected} line={link.phoneDisplay ? maskPhone(link.phoneDisplay) : null} />
        <p className="mt-4 max-w-[560px] font-sans text-base leading-6 text-ink">{COPY.waTip}</p>
        {/* ACC-17b's four taps: Meta does not let us disconnect a coexistence number; he does, on his phone. */}
        <p data-testid="wa-disconnect" className="mt-4 max-w-[560px] font-sans text-[15px] leading-6 text-ink-secondary">
          {COPY.waDisconnectLead}{' '}
          {COPY.waDisconnectTaps.map((t, i) => (
            <span key={t}>
              {i > 0 && <span aria-hidden="true"> › </span>}
              <span className="font-medium text-ink">{t}</span>
            </span>
          ))}
        </p>
      </>
    )
  }

  const canOpen = !!launch && sdk === 'ready'
  const store = storeLink(typeof navigator === 'undefined' ? '' : navigator.userAgent)

  return (
    <>
      <Heading>{COPY.waTitle}</Heading>
      <Lead>{COPY.waBody}</Lead>

      {phase.kind === 'working' ? (
        <div role="status" className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-white p-5 shadow-light">
          <Loader2 aria-hidden="true" className="size-7 shrink-0 animate-spin text-secondary" strokeWidth={2} />
          <div>
            <p className="font-sans text-base font-medium text-ink">{COPY.waWaitTitle}</p>
            <p className="font-sans text-[15px] leading-5 text-ink-secondary">{COPY.waWaitBody}</p>
          </div>
        </div>
      ) : (
        <>
          {phase.kind === 'failed' && (() => {
            const f = failureCopy(phase.result)
            return (
              <StatusCard ok={false} title={f.title} line={f.line}>
                {phase.result === 'whatsapp_normal' && (
                  <a href={store} target="_blank" rel="noopener noreferrer"
                    className={`mt-2 inline-flex h-10 items-center rounded-full font-sans text-[15px] font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`}>
                    {COPY.personalLink}
                  </a>
                )}
              </StatusCard>
            )
          })()}
          <ol className="mt-6 space-y-3">
            {COPY.waSteps.map((t, i) => (
              <li key={t} className="flex gap-3 font-sans text-base leading-6 text-ink">
                <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-green-soft font-sans text-sm font-medium text-green-d">{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          {/* ASI-13: what connecting turns off, said before Meta's window (coexistence). */}
          <h3 id="wa-changes" className="mt-6 font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{CONNECT_COPY.changesLabel}</h3>
          <ul aria-labelledby="wa-changes" className="mt-2.5 max-w-[560px] space-y-2">
            {CONNECT_COPY.changes.map((t) => (
              <li key={t} className="flex gap-3 font-sans text-[15px] leading-[22px] text-ink">
                <span aria-hidden="true" className="mt-[8px] size-1.5 shrink-0 rounded-full bg-secondary" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <div className="mt-7 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-4">
            {readFailed ? (
              <Button variant="outline" onClick={onRetryRead}>{COPY.retry}</Button>
            ) : (
              <Button
                variant="main"
                className="w-full sm:w-auto"
                disabled={!canOpen}
                isLoading={!!launch && sdk === 'loading'}
                onClick={() => { if (launch) void connect(launch) }}
              >
                {phase.kind === 'failed' ? COPY.tryAgain : COPY.waButton}
              </Button>
            )}
            {!(phase.kind === 'failed' && phase.result === 'whatsapp_normal') && <button type="button" onClick={() => setPersonal(true)}
              className={`inline-flex h-10 cursor-pointer items-center justify-center rounded-full px-1 font-sans text-[15px] font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`}>
              {COPY.waNormal}
            </button>}
          </div>
          {readFailed && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{COPY.waLoadError}</p>}
          {sdk === 'blocked' && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{COPY.waBlocked}</p>}
        </>
      )}

      <Modal isOpen={personal} onClose={() => setPersonal(false)} title={COPY.personalTitle} placement="sheet">
        <p className="font-sans text-base text-ink-secondary">{COPY.personalBody}</p>
        <DialogActions>
          <Button variant="ghost" onClick={() => setPersonal(false)}>{COPY.close}</Button>
          <a href={store} target="_blank" rel="noopener noreferrer" onClick={() => setPersonal(false)}
            className={`inline-flex h-12 items-center justify-center rounded-full bg-secondary px-6 font-sans text-[15px] font-bold uppercase tracking-[1px] text-white hover:bg-green-d ${FOCUS_RING}`}>
            {COPY.personalAction}
          </a>
        </DialogActions>
      </Modal>
    </>
  )
}
