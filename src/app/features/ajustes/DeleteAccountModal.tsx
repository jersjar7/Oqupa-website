import { useEffect, useRef, useState } from 'react'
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
 * (ACC-17b) — the account, and with it that answer, is gone afterwards; a
 * press before the answer arrives waits for it (review round 1, L8).
 * Eliminar waits until it is known whether she is an inmobiliaria's titular
 * (`loading`), so the hand-over line is never missing (M3).
 * ACC-17e: an Apple-signed-in account is asked by Apple again first, straight
 * from the press, and its Apple token is revoked; closing Apple's window
 * stops here with a calm line, nothing deleted.
 */
export default function DeleteAccountModal({
  open, onClose, ctx, isTitular, loading = false, onDeleted,
}: {
  open: boolean
  onClose: () => void
  ctx: AccountContext | 'unknown' | null
  isTitular: boolean | 'unknown'
  loading?: boolean
  onDeleted: (hadWhatsapp: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const whatsapp = useRef<Promise<boolean>>(Promise.resolve(false))

  useEffect(() => {
    if (!open) return
    setError(null)
    setNotice(null)
    // Never held up for long: past 8 s the deletion goes on, and the steps
    // still go by email.
    whatsapp.current = Promise.race([
      loadStatus().then((s) => s?.state === 'connected' || s?.state === 'pending').catch(() => false),
      new Promise<boolean>((r) => setTimeout(() => r(false), 8000)),
    ])
  }, [open])

  const lines = deleteAccountLines(ctx, isTitular)

  async function confirm(skipApple = false) {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    // First, before any other await (Safari blocks a late window).
    const apple = await authService.confirmAppleBeforeDeletion(skipApple ? { skipApple: true } : undefined)
    if (!apple.proceed) {
      setNotice(apple.message)
      setBusy(false)
      return
    }
    accountExit.start()
    const hadWhatsapp = await whatsapp.current
    const timedOut = (e: unknown) => {
      const code = (e as { code?: unknown } | null)?.code
      return code === 'functions/deadline-exceeded' || code === 'functions/unavailable'
    }
    try {
      try {
        await authService.deleteAccount()
      } catch (first) {
        // No answer in time: the server may have finished (round 2), or
        // stopped half-way with the profile already gone, which would leave
        // an account no page can delete (round 3, #1). Gone: done. Still
        // there: ask once more — the deletion is safe to repeat.
        if (!timedOut(first)) throw first
        if (await authService.accountGone()) {
          await authService.logout().catch(() => {})
        } else {
          await authService.deleteAccount()
        }
      }
      accountExit.done()
      onDeleted(hadWhatsapp)
    } catch (err) {
      accountExit.failed()
      setError(getAccountDeleteError(err).message)
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={open} onClose={() => { if (!busy) onClose() }} title="Antes de eliminar tu cuenta" placement="sheet" size="lg">
      <div className="grid gap-3 sm:grid-cols-[3fr_2fr]">
        <Box label="Deja de verse" items={lines.goes} />
        <Box label="Se queda" items={lines.stays} />
      </div>
      {lines.handOver && <p className="mt-4 font-sans text-[15px] leading-[21px] text-ink">{lines.handOver}</p>}
      <p className="mt-4 font-sans text-base font-medium text-ink">No se puede deshacer.</p>
      {notice && (
        <div className="mt-3">
          <p role="status" className="font-sans text-[15px] leading-[21px] text-ink">{notice}</p>
          <button type="button" className="mt-1 font-sans text-[15px] leading-[21px] text-ink underline underline-offset-2 disabled:opacity-50" onClick={() => void confirm(true)} disabled={busy}>Eliminar sin confirmar con Apple</button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-error-strong">{error}</p>}
      <DialogActions>
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>No, volver</Button>
        <Button type="button" variant="destructive" onClick={() => void confirm()} isLoading={busy} disabled={busy || loading} reason={loading && !busy ? 'Revisando tu cuenta…' : undefined}>Eliminar mi cuenta</Button>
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
