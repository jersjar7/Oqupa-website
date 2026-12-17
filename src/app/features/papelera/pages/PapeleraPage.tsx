// F-06 on the website — Papelera (concept w-ia-act-trash and
// w-ia-act-trash-restore): what the person removed, newest first, each with
// Restaurar for 30 days. Restaurar asks first, then sends listing.restore; the
// listing comes back to Mis propiedades desactivada.
//
// Behind the `papelera` server switch (config/capabilities; missing = off, so
// production never shows it). The entries themselves are behind the
// `papeleraRead` RULES flag (config/rulesFlags): with it off the read is
// refused and the page says Papelera is not available yet.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Trash2 } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Button from '@/app/components/ui/Button'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import { ToastProvider, useToast, useToastLift } from '@/app/components/ui/Toast'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { thumbnail } from '@/lib/imageUrl'
import { invalidateListingQueries } from '@/lib/listingQueries'
import { useMyTrash } from '../hooks/useMyTrash'
import { newIdempotencyKey, restoreTrashEntry } from '../services/papeleraService'
import {
  dayMonth, isRestorableNow, purgeLine, removedLine, restoreLine, restoredToast, restoreQuestion, trashTitle, TRASH_EMPTY_LINE, TRASH_LINE,
  type TrashEntry,
} from '../lib/trashDisplay'
import { PAPELERA_SWITCH } from '../papeleraSwitch'

const NOT_YET = new Set(['permission-denied', 'failed-precondition'])
// Above the phone's bottom tabs (56 px + the home line), as on Actividad.
const TOAST_LIFT_PX = 64

export default function PapeleraPage() {
  const on = useCapabilitySwitchState(PAPELERA_SWITCH)
  // The line goes on the page, not in the top bar, which cuts it on a phone.
  useSetPageMeta({ title: 'Papelera' })

  if (on === 'loading') {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <PageSkeleton rows={3} />
      </div>
    )
  }
  if (!on) return <Navigate to="/app/listings" replace />
  return (
    <ToastProvider>
      <TrashList />
    </ToastProvider>
  )
}

function BackLink() {
  return (
    <Link
      to="/app/listings"
      className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-base text-secondary hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
    >
      <ChevronLeft aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
      Mis propiedades
    </Link>
  )
}

function TrashList() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const { data, isLoading, error, refetch } = useMyTrash(uid, true)
  const code = (error as { code?: string } | null)?.code
  useEffect(() => {
    // The missing index looks to the person exactly like the rules flag being off; say which in the console.
    if (code === 'failed-precondition') console.warn('Papelera: the trash composite index is missing on this project (accountKey, deletedAt desc).', error)
  }, [code, error])
  const restore = useRestore(uid, refetch)
  const now = new Date()
  const entries = (data ?? []).filter((e) => isRestorableNow(e, now))

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <BackLink />
      {/* ALN-05 (w-papelera, w-papelera-empty): the line sits under the title whatever the list holds. */}
      {!error && <p className="mt-2 text-[15px] text-text-secondary">{TRASH_LINE}</p>}
      <div className="mt-3">
        {isLoading ? (
          <PageSkeleton rows={3} />
        ) : error ? (
          NOT_YET.has(code ?? '') ? (
            <EmptyState className="mt-10" icon="lock" tone="muted" title="Tu papelera todavía no está disponible" />
          ) : (
            <EmptyState
              className="mt-10"
              icon="offline"
              tone="muted"
              title="No pudimos cargar tu papelera"
              line="Revisa tu internet y vuelve a intentarlo."
              action={{ label: 'Reintentar', variant: 'outline', onClick: () => void refetch() }}
            />
          )
        ) : entries.length === 0 ? (
          <EmptyState
            className="mt-10"
            icon={<Trash2 className="h-[26px] w-[26px]" strokeWidth={2} />}
            title="Tu papelera está vacía"
            line={TRASH_EMPTY_LINE}
          />
        ) : (
          <>
          <ul aria-label="Papelera" className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-white px-4 sm:px-5">
            {entries.map((e) => (
              <TrashRow key={e.id} entry={e} onRestore={restore.open} />
            ))}
          </ul>
          </>
        )}
      </div>
      <ConfirmDialog
        open={restore.target !== null}
        title={restore.target ? restoreQuestion(restore.target) : ''}
        body={restore.target ? restoreLine(restore.target) : ''}
        confirmLabel="Restaurar"
        tone="main"
        saving={restore.saving}
        error={restore.error}
        onConfirm={() => void restore.confirm()}
        onCancel={restore.close}
      />
    </div>
  )
}

function TrashRow({ entry, onRestore }: { entry: TrashEntry; onRestore: (e: TrashEntry) => void }) {
  const purge = purgeLine(entry)
  return (
    // Phone: the button gets its own line under the house, full width.
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-4">
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <span
          aria-hidden="true"
          className="h-14 w-[72px] shrink-0 rounded-xl bg-surface-strong bg-cover bg-center"
          style={entry.photo ? { backgroundImage: `url(${thumbnail(entry.photo)})` } : undefined}
        />
        <span className="min-w-0 flex-1">
          <span data-title="" className="block font-sans text-base font-medium text-ink">{trashTitle(entry)}</span>
          <span className="block text-sm text-text-secondary">
            <MetaLine parts={[removedLine(entry), ...(entry.deletedAt ? [dayMonth(entry.deletedAt)] : [])]} />
          </span>
          {/* Until when it can be restored: the fact he acts on, in ink (concept w-ia-act-trash). */}
          {purge && <span className="block whitespace-nowrap text-sm text-ink">{purge}</span>}
        </span>
      </span>
      <Button variant="outline" size="sm" className="w-full shrink-0 sm:w-auto" onClick={() => onRestore(entry)}>
        Restaurar
      </Button>
    </li>
  )
}

/**
 * "Quitada por ChatGPT · lo aprobaste tú · 13 dic": each part after the first
 * keeps its dot and never breaks inside, so a narrow row wraps on the dots
 * ("lo aprobaste tú" stays whole, no "·" is left alone at a line's end).
 */
function MetaLine({ parts }: { parts: string[] }) {
  const [first, ...rest] = parts.flatMap((p) => p.split(' · '))
  return (
    <>
      {first}
      {rest.map((p, i) => (
        <span key={i}>
          {' '}
          <span className="whitespace-nowrap">· {p}</span>
        </span>
      ))}
    </>
  )
}

/** Server refusals that will not change by trying again: the list is read again. */
const FINAL_REFUSALS = new Set(['invalid', 'not_found', 'forbidden', 'wrong_account', 'not_available'])

/**
 * Restaurar: one confirm window for the page, the same rules as Actividad's
 * Deshacer. The request key is made when the window opens and kept for a retry
 * after a lost answer; a server refusal gets a new key. Success is a toast.
 */
function useRestore(uid: string | null, refetch: () => unknown) {
  const toast = useToast()
  const queryClient = useQueryClient()
  useToastLift(useIsDesktop() ? 0 : TOAST_LIFT_PX)
  const [target, setTarget] = useState<TrashEntry | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef('')
  const inFlight = useRef(false)

  const open = useCallback((e: TrashEntry) => {
    key.current = newIdempotencyKey()
    setError(null)
    setTarget(e)
  }, [])

  const close = useCallback(() => {
    if (inFlight.current) return
    setTarget(null)
    setError(null)
  }, [])

  const confirm = useCallback(async () => {
    if (!target || !uid || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setError(null)
    const r = await restoreTrashEntry({ trashId: target.id, uid, idempotencyKey: key.current })
    inFlight.current = false
    setSaving(false)
    if (r.ok) {
      setTarget(null)
      toast.show({ kind: 'done', message: restoredToast(target.propertyType) })
      void refetch()
      void invalidateListingQueries(queryClient, r.listingId ?? undefined)
      return
    }
    setError(r.message)
    if (r.code !== 'error') key.current = newIdempotencyKey()
    if (FINAL_REFUSALS.has(r.code)) void refetch()
  }, [target, uid, toast, refetch, queryClient])

  return { target, saving, error, open, close, confirm }
}
