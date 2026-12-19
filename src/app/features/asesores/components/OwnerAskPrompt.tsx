// NEG-15c — «Tu asesor se unió a una inmobiliaria: responder» on the website
// (concept E10 over Mis propiedades; L87 a full page on a phone, where the
// email is almost always opened; ADR-086 #7, ADR-099 #9). The same question as
// the app's sheet (G20), SEGUIR CON MIGUEL first, then ELEGIR OTRO ASESOR and
// «Ya no quiero ayuda». Closing it answers nothing.
//
// Shown once per reminder on this browser (lib/ownerAsk.ts seenIdAt), and
// always for the question the email's buttons name (?tuAsesor=<listingId>).
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, X } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import AsesorMonogram from './AsesorMonogram'
import {
  OWNER_ASK_COPY, markSeen, seenIdAt, wasSeen, type OwnerAsk, type OwnerAskAnswer,
} from '../lib/ownerAsk'
import { answerOwnerAsk, newIdempotencyKey, readOwnerAsks } from '../services/ownerAskService'

interface Props {
  uid: string | null
  /** `webOwnerAsk` with the server's `ownerAskApp` and the gateway. */
  on: boolean
  /** The server's `ownerAskLapse`: the window says until when. */
  lapse: boolean
  /** From the email (?tuAsesor=…): this question opens even if shown before. */
  openListingId: string | null
  now?: () => number
  /** SEGUIR: E11's toast line. */
  onKept: (line: string) => void
  /** ELEGIR OTRO ASESOR: he no longer serves it; Asesores interesados opens. */
  onChooseOther: (listingId: string) => void
  /** «Ya no quiero ayuda». */
  onAnswered: () => void
  /** Closed without answering. */
  onClosed: () => void
}

export default function OwnerAskPrompt({
  uid, on, lapse, openListingId, now = Date.now, onKept, onChooseOther, onAnswered, onClosed,
}: Props) {
  const [ask, setAsk] = useState<OwnerAsk | null>(null)
  const nowRef = useRef(now)
  nowRef.current = now
  // One question a visit: after she closes one, the next waits (review r1).
  const shownRef = useRef(false)

  useEffect(() => {
    if (!on || !uid) return
    let live = true
    void (async () => {
      const asks = await readOwnerAsks(uid, newIdempotencyKey())
      if (!live || !asks) return
      const t = nowRef.current()
      // Rule off: once per question (the time before any reminder).
      const idOf = (a: OwnerAsk) => seenIdAt(a, lapse ? t : 0)
      const pick = asks.find((a) => a.listingId === openListingId)
        ?? (shownRef.current ? undefined : asks.find((a) => !wasSeen(uid, idOf(a))))
      if (!pick) return
      shownRef.current = true
      markSeen(uid, idOf(pick))
      setAsk(pick)
    })()
    return () => { live = false }
  }, [on, uid, lapse, openListingId])

  if (!ask || !uid) return null
  const close = () => { setAsk(null); onClosed() }
  const done = (answer: OwnerAskAnswer) => {
    setAsk(null)
    if (answer === 'keep') onKept(OWNER_ASK_COPY.kept(ask))
    else if (answer === 'other') onChooseOther(ask.listingId)
    else onAnswered()
  }
  return <OwnerAskWindow ask={ask} uid={uid} lapse={lapse} onClose={close} onDone={done} />
}

function OwnerAskWindow({
  ask, uid, lapse, onClose, onDone,
}: { ask: OwnerAsk; uid: string; lapse: boolean; onClose: () => void; onDone: (a: OwnerAskAnswer) => void }) {
  const desktop = useIsDesktop()
  const [sending, setSending] = useState<OwnerAskAnswer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const key = useRef<{ answer: OwnerAskAnswer; key: string } | null>(null)
  // Focus starts on the question, not on ✕ (showModal would ring it, unlike E10).
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const id = requestAnimationFrame(() => titleRef.current?.focus())
    return () => cancelAnimationFrame(id)
  }, [])
  // While her answer is on its way the window stays: its outcome must land.
  const close = () => { if (!sending) onClose() }

  async function send(answer: OwnerAskAnswer) {
    if (sending) return
    setSending(answer)
    setError(null)
    // A lost answer is resent with the same key; another answer gets a new one.
    if (key.current?.answer !== answer) key.current = { answer, key: newIdempotencyKey() }
    const r = await answerOwnerAsk({ listingId: ask.listingId, uid, answer, idempotencyKey: key.current.key })
    setSending(null)
    if (r.ok) { onDone(answer); return }
    if (r.code !== 'error') key.current = null
    setError(r.message)
  }

  const head = (
    <div className="flex items-start gap-3.5">
      <AsesorMonogram name={ask.asesorName ?? ''} size={desktop ? 48 : 44} />
      <div className="min-w-0">
        {/* Balanced lines as E10. */}
        <h2 ref={titleRef} tabIndex={-1} className="font-serif text-[20px] font-normal leading-[26px] text-ink [text-wrap:balance] focus:outline-none">{OWNER_ASK_COPY.title(ask)}</h2>
        <p className="mt-0.5 text-[13px] leading-[18px] text-ink-secondary">{OWNER_ASK_COPY.helps(ask)}</p>
      </div>
    </div>
  )
  const body = <p className="text-[15px] leading-[22px] text-ink">{OWNER_ASK_COPY.body(ask, lapse)}</p>
  const fail = error && (
    <p role="alert" className="flex items-start gap-1.5 text-[15px] leading-5 text-error-strong">
      <AlertCircle aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] shrink-0 text-error" />{error}
    </p>
  )
  const actions = (
    <div className="flex flex-col gap-2.5">
      <Button variant="main" className="h-12 w-full" isLoading={sending === 'keep'} disabled={!!sending && sending !== 'keep'} onClick={() => void send('keep')}>
        {OWNER_ASK_COPY.keep(ask)}
      </Button>
      <Button variant="outline" className="h-12 w-full" isLoading={sending === 'other'} disabled={!!sending && sending !== 'other'} onClick={() => void send('other')}>
        {OWNER_ASK_COPY.other}
      </Button>
      <Button variant="text" className="mt-1 h-11 w-full" isLoading={sending === 'none'} disabled={!!sending && sending !== 'none'} onClick={() => void send('none')}>
        {OWNER_ASK_COPY.none}
      </Button>
    </div>
  )

  if (desktop) {
    return (
      <Modal isOpen onClose={close} ariaLabel={OWNER_ASK_COPY.label} kicker={OWNER_ASK_COPY.label} kickerAsLabel>
        <div className="flex flex-col gap-4">
          {head}
          {body}
          {fail}
          <div className="mt-1">{actions}</div>
        </div>
      </Modal>
    )
  }

  // L87: a full page on a phone — «Tu asesor» with ✕, the question, the
  // answers at the bottom within thumb reach.
  return (
    <div role="dialog" aria-modal="true" aria-label={OWNER_ASK_COPY.label} className="fixed inset-0 z-[100] flex flex-col bg-white">
      <div className="relative flex h-14 shrink-0 items-center justify-center px-4">
        <button
          type="button"
          onClick={close}
          aria-label="Cerrar"
          className="absolute left-2 flex h-11 w-11 items-center justify-center rounded-lg text-ink transition-colors hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <X className="h-5 w-5" />
        </button>
        <p className="font-sans text-[15px] font-medium text-ink">{OWNER_ASK_COPY.label}</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-6">
        {head}
        {body}
        {fail}
      </div>
      <div className="shrink-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3">{actions}</div>
    </div>
  )
}
