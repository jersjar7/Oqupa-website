// GAP-02 — Reporte enviado (A22 w-x-reportsent): «Gracias, lo revisamos»,
// «Te avisamos qué decidimos.» and, under it, «¿Bloquear a Lucía?» with
// Bloquear — one tap, as in the app (B27). LISTO goes back to the listing.
import { CircleCheck } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { OffererAvatar } from '@/app/features/listings/detail/OfferersPanel'
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'
import { blockQuestion, REPORT_BLOCK_WORDS as W } from './reportBlockWords'

export default function ReportSentDialog({
  open, onClose, signedIn, blockOffer, blocking, blockError,
}: {
  open: boolean
  onClose: () => void
  /** Only an account hears back about a report. */
  signedIn: boolean
  /** The publisher to offer to block; null when there is nobody to offer. */
  blockOffer: { offerer: Offerer; onBlock: () => void } | null
  blocking: boolean
  blockError: string | null
}) {
  return (
    <Modal isOpen={open} onClose={() => { if (!blocking) onClose() }} ariaLabel="Reporte enviado">
      <div className="-mt-2 flex flex-col items-center gap-2 text-center">
        <span aria-hidden="true" className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-green-soft text-secondary">
          <CircleCheck className="h-8 w-8" strokeWidth={2} />
        </span>
        <h2 className="mt-1 font-serif text-[22px] font-normal leading-snug text-ink">{W.thanks}</h2>
        {signedIn && <p className="font-sans text-base text-ink-secondary">{W.willTell}</p>}
      </div>
      {blockOffer && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-surface-muted px-3.5 py-3">
          <OffererAvatar offerer={blockOffer.offerer} size={36} />
          <span className="min-w-0 flex-1 font-sans text-[15px] font-medium text-ink">{blockQuestion(blockOffer.offerer)}</span>
          <button
            type="button"
            onClick={blockOffer.onBlock}
            disabled={blocking}
            aria-busy={blocking}
            className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-full px-2 font-sans text-[15px] font-medium text-error-strong hover:underline disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            {W.block}
          </button>
        </div>
      )}
      {blockError && <p role="alert" className="mt-3 text-[15px] text-error-strong">{blockError}</p>}
      <Button variant="main" onClick={onClose} disabled={blocking} className="mt-5 w-full">{W.done}</Button>
    </Modal>
  )
}
