import { useEffect, useState } from 'react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import { authService } from '@/services/authService'
import { getAccountDeleteError } from '@/lib/authErrors'
import { loadStatus } from '@/app/features/whatsapp/whatsappService'
import type { AccountContext } from '@/app/features/account/accountContext'
import { deleteAccountLines } from '@/app/features/entrar/webAccount'
import { accountExit } from './accountExit'

/**
 * DISC-11 (W-I9) — "Antes de eliminar tu cuenta": the phone's two lists
 * (Deja de verse / Se queda), the hand-over rule in one line for an
 * inmobiliaria's titular, "No se puede deshacer." and the two choices.
 * The server (deleteUserAccount) does the deleting; nothing happens here
 * until it answers. Whether a WhatsApp Business is connected is read when
 * the window opens, so Cuenta eliminada can show the four Desconectar taps
 * (ACC-17b) — the account, and with it that answer, is gone afterwards.
 */
export default function DeleteAccountModal({
  open, onClose, ctx, isTitular, onDeleted,
}: {
  open: boolean
  onClose: () => void
  ctx: AccountContext | null
  isTitular: boolean
  onDeleted: (hadWhatsapp: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [whatsapp, setWhatsapp] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setWhatsapp(false)
    let live = true
    void loadStatus().then((s) => {
      if (live) setWhatsapp(s?.state === 'connected' || s?.state === 'pending')
    }).catch(() => {})
    return () => { live = false }
  }, [open])

  const lines = deleteAccountLines(ctx, isTitular)

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError(null)
    accountExit.start()
    try {
      await authService.deleteAccount()
      onDeleted(whatsapp)
    } catch (err) {
      accountExit.failed()
      setError(getAccountDeleteError(err).message)
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={open} onClose={() => { if (!busy) onClose() }} title="Antes de eliminar tu cuenta" placement="sheet">
      <div className="grid gap-3 sm:grid-cols-2">
        <Box label="Deja de verse" items={lines.goes} />
        <Box label="Se queda" items={lines.stays} />
      </div>
      {lines.handOver && <p className="mt-4 font-sans text-[15px] leading-[21px] text-ink">{lines.handOver}</p>}
      <p className="mt-4 font-sans text-base font-medium text-ink">No se puede deshacer.</p>
      {error && <p role="alert" className="mt-3 text-sm text-error-strong">{error}</p>}
      <DialogActions>
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>No, volver</Button>
        <Button type="button" variant="destructive" onClick={() => void confirm()} isLoading={busy} disabled={busy}>Eliminar mi cuenta</Button>
      </DialogActions>
    </Modal>
  )
}

function Box({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="rounded-xl bg-surface-muted px-4 py-3.5">
      <div className="font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{label}</div>
      <ul className="mt-2 space-y-2">
        {items.map((t) => (
          <li key={t} className="font-sans text-[15px] leading-[21px] text-ink">{t}</li>
        ))}
      </ul>
    </div>
  )
}
