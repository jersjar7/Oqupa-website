import { useEffect, useState } from 'react'
import { Modal } from '@/app/components/ui'
import { REPORT as W } from './aiConnectionsWords'
import { factsOf, rowAccountLine, type AccountFacts, type ConnectionRow } from './aiConnectionsModel'
import { newReportId, sendReport, type ReasonId } from './reportService'
import { BTN_MAIN, BTN_OFF, BTN_QUIET } from './ConnectionsParts'

type Facts = AccountFacts | ReturnType<typeof factsOf>

/**
 * «Reportar un problema» (w-ia-report): which connection, what happened, a few words. It reaches support by email
 * (the same door as Escríbenos) and is answered at her account's address.
 */
export default function ReportProblemSheet({ open, onClose, rows, facts, initialId = null }: {
  open: boolean
  onClose: () => void
  rows: ConnectionRow[]
  facts: Facts
  initialId?: string | null
}) {
  const choosable = rows.filter((r) => r.connectionId)
  const [connection, setConnection] = useState<string>('')
  const [reason, setReason] = useState<ReasonId>('hizo')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [requestId, setRequestId] = useState(newReportId)

  useEffect(() => {
    if (!open) return
    setConnection(initialId ?? choosable[0]?.connectionId ?? '')
    setReason('hizo'); setText(''); setError(null); setSent(false); setBusy(false); setRequestId(newReportId())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const chosen = choosable.find((r) => r.connectionId === connection) ?? null
  const label = (r: ConnectionRow) => `${r.providerName} · ${rowAccountLine(r, facts).split(' · ')[0]}`

  async function send() {
    if (busy) return
    if (reason === 'otro' && !text.trim()) { setError(W.needsText); return }
    setBusy(true); setError(null)
    const r = await sendReport({
      connectionLabel: chosen ? label(chosen) : null, connectionId: chosen?.connectionId ?? null, reason, text, requestId,
    })
    setBusy(false)
    if (r.status === 'sent') { setSent(true); return }
    setError(r.message || W.failed)
  }

  return (
    <Modal isOpen={open} onClose={onClose} title={W.title} placement="sheet">
      {sent ? (
        <div>
          <p role="status" className="font-sans text-[15px] leading-[22px] text-ink">{W.sent}</p>
          <button type="button" onClick={onClose} className={`${BTN_MAIN} mt-5 w-full`}>OK</button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void send() }}>
          <p className="-mt-1 font-sans text-sm text-ink-secondary">{W.sub}</p>
          {choosable.length > 0 && (
            <div className="mt-4">
              <label htmlFor="rep-conn" className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{W.connection}</label>
              <select id="rep-conn" value={connection} onChange={(e) => { setConnection(e.target.value); setRequestId(newReportId()) }}
                className="mt-1 min-h-12 w-full rounded-xl border border-border bg-white px-3 font-sans text-[15px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
                {choosable.map((r) => <option key={r.connectionId!} value={r.connectionId!}>{label(r)}</option>)}
              </select>
            </div>
          )}
          <fieldset className="mt-4">
            <legend className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{W.what}</legend>
            <div className="mt-1 flex flex-col">
              {W.reasons.map((x) => (
                <label key={x.id} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border font-sans text-[15px] text-ink last:border-b-0">
                  <input type="radio" name="rep-reason" value={x.id} checked={reason === x.id} onChange={() => { setReason(x.id); setRequestId(newReportId()) }} className="h-5 w-5 flex-none accent-[#3A6A55]" />
                  {x.label}
                </label>
              ))}
            </div>
          </fieldset>
          <textarea aria-label={W.placeholder} placeholder={W.placeholder} value={text} maxLength={W.max} onChange={(e) => { setText(e.target.value); setRequestId(newReportId()) }} rows={3}
            className="mt-3 w-full resize-none rounded-xl border border-border bg-white px-3 py-3 font-sans text-[15px] text-ink placeholder:text-ink-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary" />
          {error && <p role="alert" className="mt-2 font-sans text-[14px] text-error-strong">{error}</p>}
          <div className="mt-4 grid grid-cols-2 items-center gap-3">
            <button type="button" className={BTN_QUIET} onClick={onClose} disabled={busy}>{W.cancel}</button>
            {busy
              ? <button type="button" className={BTN_OFF} disabled aria-disabled="true">{W.sending}</button>
              : <button type="submit" className={BTN_MAIN}>{W.send}</button>}
          </div>
        </form>
      )}
    </Modal>
  )
}
