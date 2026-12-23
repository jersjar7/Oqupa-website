// DISC-27 (w-report, m-w-reportar) — Reportar asks whom first. A shared house has several offerers, so nothing is
// preselected and Enviar reporte stays off until a person (when there are several) and a reason are chosen. Under
// it, the owner's way in: «¿Es tu casa y no autorizaste esta publicación? Esta es mi propiedad →».
// The report is the chosen offer's own (its listing and its publisher), so the team sees the offer, not the house.
import { useEffect, useState } from 'react'
import { House } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { OffererAvatar } from '@/app/features/listings/detail/OfferersPanel'
import { DRAWN_REASONS, REPORT_WHOM_WORDS as W, type WhomOption } from './reportWhomWords'
import type { ReportReason } from '@/lib/reportReasons'
import { usePhoneSharedHouses } from '@/app/features/sharedHouses/phoneSharedHouses'

export default function ReportDialog({
  open, options, sending, onClose, onSend, onOwner,
}: {
  open: boolean
  /** Everyone she can report: one chip each. One option = nothing to choose, so no chips. */
  options: WhomOption[]
  sending: boolean
  onClose: () => void
  onSend: (target: WhomOption, reason: ReportReason) => void
  /** «Esta es mi propiedad →»; null hides the link (off, or a visitor). */
  onOwner: (() => void) | null
}) {
  const [whom, setWhom] = useState<string | null>(null)
  const [reason, setReason] = useState<number | null>(null)
  // VAR-13 (m-w-reportar): on a phone the hint sits centred under the button and the link has no arrow.
  const drawn = usePhoneSharedHouses()
  useEffect(() => { if (open) { setWhom(null); setReason(null) } }, [open])

  const several = options.length > 1
  const target = several ? options.find((o) => o.listingId === whom) ?? null : options[0] ?? null
  const ready = !!target && reason !== null

  return (
    <Modal isOpen={open} onClose={() => { if (!sending) onClose() }} title={W.title} placement="sheet" grabber>
      <p className="-mt-2 font-sans text-sm text-ink-secondary">{W.lead}</p>
      {several && (
        <>
          <p className="mt-4 font-sans text-sm font-medium uppercase text-ink-secondary" id="report-whom-label">{W.whom}</p>
          <div role="radiogroup" aria-labelledby="report-whom-label" className="mt-2 flex flex-wrap gap-2">
            {options.map((o) => {
              const on = whom === o.listingId
              return (
                <button
                  key={o.listingId}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setWhom(o.listingId)}
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5 font-sans text-sm font-medium transition-colors ${on ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted'} ${FOCUS_RING}`}
                >
                  <OffererAvatar offerer={o.offerer} size={28} />
                  {o.label}
                </button>
              )
            })}
          </div>
        </>
      )}
      <div role="radiogroup" aria-label="Motivo del reporte" className="mt-3 flex flex-col">
        {DRAWN_REASONS.map((r, i) => {
          const on = reason === i
          return (
            <button
              key={r.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setReason(i)}
              className={`flex min-h-12 cursor-pointer items-center gap-3 border-b border-border px-1 text-left font-sans text-base text-ink last:border-b-0 hover:bg-surface-muted ${FOCUS_RING}`}
            >
              <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full ${on ? 'bg-secondary' : 'bg-white inset-ring-2 inset-ring-separator'}`}>
                {on && <span className="size-2 rounded-full bg-white" />}
              </span>
              {r.label}
            </button>
          )
        })}
      </div>
      <div className="mt-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-4">
        <p className={`font-sans text-sm text-ink-secondary sm:grow ${drawn ? 'order-last text-center sm:order-none sm:text-left' : ''}`}>{ready ? ' ' : (several ? W.hint : W.hintOne)}</p>
        <Button
          variant="main"
          className="sm:min-w-[200px]"
          disabled={!ready || sending}
          isLoading={sending}
          onClick={() => { if (target && reason !== null) onSend(target, DRAWN_REASONS[reason]!.stored) }}
        >
          {W.send}
        </Button>
      </div>
      {onOwner && (
        <div className="mt-4 flex items-center gap-2.5 border-t border-border pt-4">
          <House aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" />
          <span className="min-w-0 grow font-sans text-sm text-ink">{W.owner}</span>
          <button type="button" onClick={onOwner} className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap rounded font-sans text-[15px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}>
            {W.ownerLink}{!drawn && ' →'}
          </button>
        </div>
      )}
    </Modal>
  )
}
