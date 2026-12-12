import { useEffect, useState } from 'react'
import { Button } from '@/app/components/ui'
import Modal from '@/app/components/ui/Modal'
import TermsCheckbox from './TermsCheckbox'

/**
 * Clickwrap (Jerson, 2026-12-12). The "Entra a Oqupa" door has no terms box,
 * but Google and "Crea tu cuenta con este correo" can still reach someone
 * with no account. Before that account is created they see this step: the
 * same box as "Crea tu cuenta", and CONTINUAR, which waits for it. Existing
 * accounts never see it. The app shows the same sheet (NewAccountTermsSheet).
 *
 * Closing it any way at all (Cancelar, the ×, Esc, a click outside) is a no.
 */
export default function NewAccountTermsSheet({
  open,
  email,
  busy = false,
  onContinue,
  onCancel,
}: {
  open: boolean
  email?: string | null
  busy?: boolean
  onContinue: () => void
  onCancel: () => void
}) {
  const [accepted, setAccepted] = useState(false)
  // Every opening starts unticked.
  useEffect(() => {
    if (open) setAccepted(false)
  }, [open])

  return (
    <Modal
      isOpen={open}
      onClose={() => {
        if (!busy) onCancel()
      }}
      title="Crea tu cuenta"
      placement="sheet"
      dataAttributes={{ 'data-sheet': 'new-account-terms' }}
    >
      {email && (
        // The address on its own line with no full stop (people copy it), so it
        // never breaks at a hyphen; only
        // one too long for the width breaks, anywhere (design review).
        <p className="font-sans text-[15px] leading-[21px] text-text-secondary">
          Aún no hay una cuenta de Oqupa con
          <span className="block break-all text-ink">{email}</span>
        </p>
      )}
      <div className="mt-4">
        <TermsCheckbox checked={accepted} onChange={setAccepted} />
      </div>
      <Button
        type="button"
        variant="main"
        className="mt-5 w-full"
        disabled={!accepted || busy}
        isLoading={busy}
        onClick={() => {
          if (accepted && !busy) onContinue()
        }}
      >
        Continuar
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="mt-2 w-full"
        disabled={busy}
        onClick={onCancel}
      >
        Cancelar
      </Button>
    </Modal>
  )
}
