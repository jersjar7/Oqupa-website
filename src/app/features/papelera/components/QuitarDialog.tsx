// F-06 on the website — "¿Quitar tu publicación?" (concept w-x-delete).
//
// Shown instead of the old inline "¿Eliminar…?" only while the `papelera`
// server switch is on. ONE gateway command, `listing.delete`, with the version
// the person is looking at: the listing leaves and Oqupa keeps it 30 days in
// Papelera (ADR-081). Success is the toast "Se quitó" with Deshacer, which
// calls `listing.restore` with the Papelera id this removal answered.
//
// The request key is made when the window opens and kept for a retry after a
// lost answer (the same key never removes twice); a server refusal gets a new
// key for the next try — the same rule as Actividad's Deshacer.
//
// Mounted only while open, inside the page's <ToastProvider>. The card goes
// away once Mis propiedades is read again, so Deshacer uses nothing of the
// card's: only the page's toast and the query cache.
import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { useToast } from '@/app/components/ui/Toast'
import { useAuthStore } from '@/stores/authStore'
import { invalidateListingQueries } from '@/lib/listingQueries'
import { newIdempotencyKey, removeListing, restoreTrashEntry } from '../services/papeleraService'
import { quitarBody, restoredToast } from '../lib/trashDisplay'
import { PAPELERA_QUERY_KEY } from '../papeleraSwitch'

export const REMOVED_TOAST = 'Se quitó'

interface QuitarDialogProps {
  listingId: string
  /** The listing's `version` as on screen (missing = 0, as on the server). */
  version: number | undefined
  /** "Casa en Castilla · US$ 96,000". */
  summary: string
  boostLive: boolean
  /** The listing's type: Deshacer's toast agrees with it («desactivado» for a departamento). */
  propertyType?: string | null
  onClose: () => void
}

export default function QuitarDialog({ listingId, version, summary, boostLive, propertyType, onClose }: QuitarDialogProps) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const queryClient = useQueryClient()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef(newIdempotencyKey())
  // State is a render late; a double click must not send twice.
  const inFlight = useRef(false)

  const refresh = useCallback(() => {
    void invalidateListingQueries(queryClient, listingId)
    void queryClient.invalidateQueries({ queryKey: PAPELERA_QUERY_KEY })
  }, [queryClient, listingId])

  const confirm = useCallback(async () => {
    if (!uid || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setError(null)
    const r = await removeListing({
      listingId,
      uid,
      expectedVersion: Number.isInteger(version) ? (version as number) : 0,
      idempotencyKey: key.current,
    })
    inFlight.current = false
    setSaving(false)
    if (!r.ok) {
      setError(r.message)
      // Answered by the server: the next try is a new request.
      if (r.code !== 'error') key.current = newIdempotencyKey()
      return
    }
    onClose()
    refresh()
    const trashId = r.trashId
    let undone = false
    toast.show({
      kind: 'done',
      message: REMOVED_TOAST,
      action: trashId
        ? {
            label: 'Deshacer',
            onClick: () => {
              if (undone) return
              undone = true
              void restoreTrashEntry({ trashId, uid, idempotencyKey: newIdempotencyKey() }).then((res) => {
                refresh()
                if (res.ok) toast.show({ kind: 'done', message: restoredToast(propertyType) })
                else toast.show({ kind: 'error', message: res.message })
              })
            },
          }
        : undefined,
    })
  }, [uid, listingId, version, propertyType, onClose, refresh, toast])

  return (
    <ConfirmDialog
      open
      title="¿Quitar tu publicación?"
      body={(
        <>
          <span className="block font-sans text-[15px] text-ink">{summary}</span>
          <span className="mt-2 block">{quitarBody({ boostLive })}</span>
        </>
      )}
      confirmLabel="Eliminar"
      tone="destructive"
      saving={saving}
      error={error}
      onConfirm={() => void confirm()}
      onCancel={onClose}
    />
  )
}
