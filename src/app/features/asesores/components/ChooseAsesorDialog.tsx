// PUB-16 — "¿Trabajar con Miguel?" (concept w-chosen; the app's
// choose_asesor_sheet.dart). Gateway on: representation.choose, and he is her
// asesor at once. Gateway off (production): today's invitation, said as one.
import { useRef, useState } from 'react'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { useAuthStore } from '@/stores/authStore'
import { ASESOR_COPY, firstName, worksFor, type ClaimLike } from '../lib/asesorChoice'
import { chooseAsesor, newIdempotencyKey } from '../services/asesorChoiceService'
import { useAsesorRefresh } from '../hooks/useAsesorRefresh'
import AsesorMonogram from './AsesorMonogram'

interface Props {
  listingId: string
  claim: ClaimLike
  gatewayOn: boolean
  /** The first name of the asesor she works with now, when this is CAMBIAR A … */
  currentFirst: string | null
  onClose: () => void
  /** 'chosen' (gateway) or 'invited' (today's invitation), with his first name. */
  onDone: (outcome: 'chosen' | 'invited', first: string) => void
}

export default function ChooseAsesorDialog({ listingId, claim, gatewayOn, currentFirst, onClose, onDone }: Props) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const refresh = useAsesorRefresh(listingId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef(newIdempotencyKey())
  // State is a render late; a double click must not send twice.
  const inFlight = useRef(false)
  const first = firstName(claim.realtorName)

  const line = !gatewayOn
    ? ASESOR_COPY.invitationLine(first)
    : currentFirst
      ? ASESOR_COPY.switchLine(first, currentFirst)
      : ASESOR_COPY.getsWhatsApp(first)
  const label = !gatewayOn
    ? ASESOR_COPY.invite(first)
    : currentFirst ? ASESOR_COPY.switchConfirm(first) : ASESOR_COPY.confirm(first)

  async function confirm() {
    if (!uid || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setError(null)
    try {
      if (gatewayOn) {
        const r = await chooseAsesor({ listingId, uid, asesorUid: claim.realtorId, idempotencyKey: key.current })
        if (!r.ok) {
          setError(r.message)
          // Answered by the server: the next try is a new request.
          if (r.code !== 'error') key.current = newIdempotencyKey()
          return
        }
        refresh()
        onDone('chosen', first)
      } else {
        try {
          const { firestoreService } = await import('@/services/firestoreService')
          await firestoreService.assignRealtorToListing(listingId, claim.realtorId, claim.realtorPhone)
        } catch {
          setError('No pudimos enviar la invitación. Revisa tu internet y vuelve a intentarlo.')
          return
        }
        refresh()
        onDone('invited', first)
      }
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return (
    <ConfirmDialog
      open
      title={ASESOR_COPY.question(first)}
      subtitle={worksFor(claim.realtorBusinessName)}
      leading={<AsesorMonogram name={claim.realtorName} size={56} />}
      extra={(
        <div className="mt-1 flex items-start gap-2.5 rounded-2xl bg-surface-muted p-4">
          <span className="mt-0.5 shrink-0 text-secondary"><WhatsAppGlyph size={20} /></span>
          <span className="text-[15px] leading-[21px] text-ink">{line}</span>
        </div>
      )}
      confirmLabel={label}
      cancelLabel={ASESOR_COPY.cancel}
      tone="main"
      stacked
      saving={saving}
      error={error}
      onConfirm={() => void confirm()}
      onCancel={onClose}
    />
  )
}
