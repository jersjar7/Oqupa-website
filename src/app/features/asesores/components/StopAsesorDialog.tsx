// PUB-16 — "¿Dejar de trabajar con Miguel?" (concept w-x-stopagent). Gateway
// on: representation.stop with the asesor she saw; off (production): today's
// removal. Either way buyers write to her again, and the listing trigger tells
// him. An older app's invitation still pending is cancelled the same way.
import { useRef, useState } from 'react'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { useAuthStore } from '@/stores/authStore'
import { ASESOR_COPY, firstName } from '../lib/asesorChoice'
import { stopAsesor, newIdempotencyKey } from '../services/asesorChoiceService'
import { useAsesorRefresh } from '../hooks/useAsesorRefresh'
import AsesorMonogram from './AsesorMonogram'

interface Props {
  listingId: string
  asesorUid: string
  asesorName: string
  /** "tu casa en Castilla" — shown as the window's second line. */
  home: string
  /** An invitation not yet accepted: "Cancelar invitación". */
  pending: boolean
  gatewayOn: boolean
  onClose: () => void
  onDone: (outcome: 'stopped' | 'cancelled') => void
}

const capital = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s)

export default function StopAsesorDialog({ listingId, asesorUid, asesorName, home, pending, gatewayOn, onClose, onDone }: Props) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const refresh = useAsesorRefresh(listingId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef(newIdempotencyKey())
  const inFlight = useRef(false)
  const first = asesorName.trim() ? firstName(asesorName) : 'tu asesor'

  async function confirm() {
    if (!uid || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setError(null)
    try {
      if (gatewayOn) {
        const r = await stopAsesor({ listingId, uid, asesorUid, idempotencyKey: key.current })
        if (!r.ok) {
          setError(r.message)
          if (r.code !== 'error') key.current = newIdempotencyKey()
          return
        }
      } else {
        try {
          const { firestoreService } = await import('@/services/firestoreService')
          await firestoreService.unassignRealtor(listingId)
        } catch {
          setError(ASESOR_COPY.stopFailed)
          return
        }
      }
      refresh()
      onDone(pending ? 'cancelled' : 'stopped')
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return (
    <ConfirmDialog
      open
      title={pending ? ASESOR_COPY.cancelInvitationQuestion(first) : ASESOR_COPY.stopQuestion(first)}
      subtitle={capital(home)}
      leading={<AsesorMonogram name={asesorName} size={56} />}
      body={ASESOR_COPY.stopMessage}
      confirmLabel={pending ? ASESOR_COPY.cancelInvitation : ASESOR_COPY.stopAction}
      cancelLabel={ASESOR_COPY.cancel}
      tone="destructive"
      stacked
      saving={saving}
      error={error}
      onConfirm={() => void confirm()}
      onCancel={onClose}
    />
  )
}
