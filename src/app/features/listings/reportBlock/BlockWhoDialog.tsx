// GAP-02 — ¿A quién quieres bloquear? (A23 w-x-block, redrawn for ADR-099
// #4): everyone who offers the house, one radio each; «No verás sus
// propiedades en oqupa.com ni en la app.» — the block is the account's.
import { useEffect, useState } from 'react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import { OffererAvatar } from '@/app/features/listings/detail/OfferersPanel'
import { REPORT_BLOCK_WORDS as W, type BlockTarget } from './reportBlockWords'

/** The line under a name, as the offerers panel says it. */
const lineOf = (t: BlockTarget) => (t.offerer.kind === 'asesor' ? 'Asesor' : null)

export default function BlockWhoDialog({
  open, targets, preselect, blocking, error, onCancel, onBlock,
}: {
  open: boolean
  targets: BlockTarget[]
  /** The publisher of the listing she is on (drawn chosen). */
  preselect: string | null
  blocking: boolean
  error: string | null
  onCancel: () => void
  onBlock: (target: BlockTarget) => void
}) {
  const [pick, setPick] = useState<string | null>(preselect)
  useEffect(() => { if (open) setPick(preselect) }, [open, preselect])
  const chosen = targets.find((t) => t.ownerId === pick) ?? null

  return (
    <Modal isOpen={open} onClose={() => { if (!blocking) onCancel() }} title={W.blockTitle}>
      <p className="-mt-2 font-sans text-base text-ink-secondary">{W.blockLine}</p>
      <div role="radiogroup" aria-label={W.blockTitle} className="mt-3 max-h-[50vh] overflow-y-auto">
        {targets.map((t) => {
          const line = lineOf(t)
          const on = pick === t.ownerId
          return (
            <label key={t.ownerId} className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-separator py-2.5 last:border-b-0">
              <OffererAvatar offerer={t.offerer} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-sans text-[15px] font-medium text-ink">{t.offerer.name}</span>
                {line && <span className="block font-sans text-sm text-ink-secondary">{line}</span>}
              </span>
              <input
                type="radio"
                name="block-who"
                value={t.ownerId}
                checked={on}
                onChange={() => setPick(t.ownerId)}
                disabled={blocking}
                aria-label={t.offerer.name}
                className="peer sr-only"
              />
              <span aria-hidden="true" className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-secondary peer-focus-visible:ring-offset-2 ${on ? 'bg-secondary' : 'inset-ring-2 inset-ring-border'}`}>
                {on && <span className="h-2 w-2 rounded-full bg-white" />}
              </span>
            </label>
          )
        })}
      </div>
      {error && <p role="alert" className="mt-3 text-[15px] text-error-strong">{error}</p>}
      <DialogActions>
        {/* Two equal halves, as drawn (A23). */}
        <Button variant="ghost" onClick={onCancel} disabled={blocking} className="w-full">{W.cancel}</Button>
        <Button variant="destructive" className="w-full" disabled={!chosen} isLoading={blocking} onClick={() => { if (chosen) onBlock(chosen) }}>
          {W.block}
        </Button>
      </DialogActions>
    </Modal>
  )
}
