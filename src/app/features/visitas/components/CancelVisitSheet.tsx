// ASI-02 — cancelling a visit, as the app does (ASI-01, board ai-visit-cancel):
// "¿Cancelar la visita de Daniel?", the visit's line, the switch "Avisarle a
// Daniel" (on: the notice is left ready afterwards, never sent by Oqupa),
// VOLVER and CANCELAR VISITA. Inside the last hour the server asks who wanted
// it (ratings R4): "¿Lo pidió Daniel?" — SÍ, LO PIDIÓ / NO, FUE DECISIÓN MÍA —
// and the cancel goes again with that answer.
import { useEffect, useRef, useState } from 'react'
import { Button, Modal, Switch } from '@/app/components/ui'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { cancelVisit, needsWhoAsked, type AgendaVisit, type RequestedBy } from '../visitasService'
import { COPY, cancelLine, cancelTitle, notifyTitle, whoAsked } from '../visitasWords'

interface Props {
  visit: AgendaVisit | null
  now: Date
  onClose: () => void
  /** Cancelled: the new version, and whether Avisarle was on. */
  onCancelled: (visit: AgendaVisit, version: number, notify: boolean) => void
}

export default function CancelVisitSheet({ visit, now, onClose, onCancelled }: Props) {
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const key = useRef<{ for: string; value: string } | null>(null)
  useEffect(() => {
    setNotify(true)
    setError(null)
    setAsking(false)
    key.current = null
  }, [visit?.visitId])

  const go = async (requestedBy?: RequestedBy) => {
    if (!visit || busy) return
    const what = `${visit.visitId}:${visit.version}:${requestedBy ?? ''}`
    if (key.current?.for !== what) key.current = { for: what, value: newIdempotencyKey() }
    setBusy(true)
    setError(null)
    const out = await cancelVisit({ visit, idempotencyKey: key.current.value, requestedBy })
    setBusy(false)
    if (out.ok) {
      setAsking(false)
      onCancelled(visit, out.version, notify)
      return
    }
    if (out.code !== 'error') key.current = null
    if (needsWhoAsked(out.message)) {
      setAsking(true)
      return
    }
    setAsking(false)
    setError(out.message)
  }

  return (
    <>
      <Modal isOpen={visit !== null && !asking} onClose={onClose} title={visit ? cancelTitle(visit) : undefined} placement="sheet">
        {visit && (
          <div className="flex flex-col gap-3">
            <p className="text-[15px] leading-5 text-ink-secondary">{cancelLine(visit, now)}</p>
            <div className="-ml-2.5">
              <Switch label={notifyTitle(visit)} checked={notify} onChange={(next) => setNotify(next)} />
            </div>
            {notify && (
              <p className="flex items-start gap-2 text-[15px] leading-5 text-ink-secondary">
                <span className="mt-px text-secondary"><WhatsAppGlyph size={18} /></span>{COPY.moveNote}
              </p>
            )}
            {error && <p role="alert" className="text-[15px] leading-5 text-error-strong">{error}</p>}
            {/* Two equal buttons, the way out first (stacked on a phone, VOLVER on top). */}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 *:min-h-12 *:w-full">
              <Button variant="outline" className="w-full" onClick={onClose}>{COPY.back}</Button>
              <Button variant="destructive" className="w-full" isLoading={busy} onClick={() => void go()}>{COPY.cancelVisit}</Button>
            </div>
          </div>
        )}
      </Modal>
      <Modal isOpen={visit !== null && asking} onClose={() => setAsking(false)} title={visit ? whoAsked(visit) : undefined} placement="sheet">
        {visit && (
          <div className="flex flex-col gap-3">
            <p className="text-[15px] leading-5 text-ink-secondary">{cancelLine(visit, now)}</p>
            {error && <p role="alert" className="text-[15px] leading-5 text-error-strong">{error}</p>}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 *:min-h-12 *:w-full">
              <Button variant="outline" className="w-full" disabled={busy} onClick={() => void go('asesorSide')}>{COPY.whoAskedNo}</Button>
              <Button variant="main" className="w-full" isLoading={busy} onClick={() => void go('buyer')}>{COPY.whoAskedYes}</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
