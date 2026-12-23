// F-03b — a plain Actividad list on the website (platform spec 05 §1), so the
// command spine can be tried before the designed Actividad screens
// (IA-32/IA-35). Deshacer (F-05): rows the server can undo carry DESHACER,
// which asks first and then sends the `undo` command (services/undoService).
//
// Behind the website switch `activityList` (config/capabilities; missing =
// off, so production never shows it until someone turns it on). The rows
// themselves are behind the `activityRead` RULES flag (config/rulesFlags):
// with that flag off the read is refused and the page says the list is not
// available yet.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { History } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { Button, ConfirmDialog, EmptyState, PageSkeleton, ToastProvider, useToast } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { useAccountContext } from '@/app/features/account/accountContext'
import CompanyActivity from '../company/CompanyActivity'
import { useListingNames, useMyActivity, type ListingName } from '../hooks/useMyActivity'
import { newIdempotencyKey, undoActivityEvent } from '../services/undoService'
import { ACTIVITY_SWITCH } from '../activitySwitch'
import {
  canUndo,
  changesOf,
  titleFor,
  resultDisplay,
  viaLabel,
  whenLabel,
  whoLabel,
  undoSummary,
  type ActivityEvent,
  type ResultTone,
} from '../lib/activityDisplay'

export { ACTIVITY_SWITCH }
const NOT_YET = new Set(['permission-denied', 'failed-precondition'])

export default function ActivityPage() {
  const on = useCapabilitySwitchState(ACTIVITY_SWITCH)
  useSetPageMeta({ title: 'Actividad', subtitle: 'Los cambios en tus publicaciones.' })

  if (on === 'loading') {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <PageSkeleton rows={3} />
      </div>
    )
  }
  if (!on) return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <ActivityEntry />
    </ToastProvider>
  )
}

/**
 * ACT-CO: a member of an inmobiliaria sees the company's Actividad (Z50, Z51);
 * everyone else the personal list, exactly as before. A failed read of her
 * membership leaves the personal list, never a guess.
 */
function ActivityEntry() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const { ctx, settled } = useAccountContext()
  if (!settled) return <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6"><PageSkeleton rows={3} /></div>
  if (ctx?.kind === 'member' && uid) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <CompanyActivity inmId={ctx.inmId} inmName={ctx.inmName} role={ctx.role} uid={uid} />
      </div>
    )
  }
  return <ActivityList />
}

// Above the phone's bottom tabs (56 px + the home line).
const TOAST_LIFT_PX = 64

/** Server refusals that will not change by trying again: the row's button goes for this visit. */
const FINAL_REFUSALS = new Set(['invalid', 'stale', 'not_found', 'forbidden', 'wrong_account', 'not_available'])

function ActivityList() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const { data, isLoading, error, refetch } = useMyActivity(uid, true)
  // A missing composite index looks to the person exactly like the rules flag
  // being off; say which one it is in the console so it never hides.
  const code = (error as { code?: string } | null)?.code
  useEffect(() => {
    if (code === 'failed-precondition') console.warn('Actividad: the activity composite index is missing on this project (inmId, visibleTo, at desc).', error)
  }, [code, error])
  const names = useListingNames(data)
  const undo = useUndo(uid, refetch)

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      {isLoading ? (
        <PageSkeleton rows={3} />
      ) : error ? (
        // Rules flag off (permission-denied) or index not built yet
        // (failed-precondition): nothing the person can fix by retrying.
        NOT_YET.has((error as { code?: string }).code ?? '') ? (
          <EmptyState
            className="mt-12"
            icon="lock"
            tone="muted"
            title="Tu actividad todavía no está disponible"
            line="Pronto verás aquí cada cambio en tus publicaciones."
          />
        ) : (
          <EmptyState
            className="mt-12"
            icon="offline"
            tone="muted"
            title="No pudimos cargar tu actividad"
            line="Revisa tu internet y vuelve a intentarlo."
            action={{ label: 'Reintentar', variant: 'outline', onClick: () => void refetch() }}
          />
        )
      ) : !data || data.length === 0 ? (
        <EmptyState
          className="mt-12"
          icon={<History className="h-[26px] w-[26px]" strokeWidth={2} />}
          title="Aún no hay actividad"
          line="Aquí verás cada cambio en tus publicaciones: quién lo hizo, cuándo y qué cambió."
        />
      ) : (
        <ActivityRows events={data} names={names} myUid={uid} onUndo={undo.open} blocked={undo.blocked} />
      )}
      <ConfirmDialog
        open={undo.target !== null}
        title="¿Deshacer este cambio?"
        body={undo.target ? undoSummary(undo.target) : undefined}
        confirmLabel="Deshacer"
        tone="main"
        saving={undo.saving}
        error={undo.error}
        onConfirm={() => void undo.confirm()}
        onCancel={undo.close}
      />
    </div>
  )
}

/**
 * DESHACER: one confirm window for the page. The request key is made when the
 * window opens and kept for a retry after a failure that may not have reached
 * the server (the same key never undoes twice); a server refusal gets a new
 * key for the next try. Success is a toast; the list is read again either way.
 */
function useUndo(uid: string | null, refetch: () => unknown) {
  const toast = useToast()
  // Phones only: the bottom tabs are not there on a computer.
  useToastLift(useIsDesktop() ? 0 : TOAST_LIFT_PX)
  const [target, setTarget] = useState<ActivityEvent | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState<ReadonlySet<string>>(() => new Set())
  const key = useRef('')
  // A request went out from this window: closing it reads the list again
  // (a refusal is a new row; a lost answer may have undone it after all).
  const tried = useRef(false)
  // State is a render late; a double tap must not send twice.
  const inFlight = useRef(false)

  const open = useCallback((e: ActivityEvent) => {
    key.current = newIdempotencyKey()
    tried.current = false
    setError(null)
    setTarget(e)
  }, [])

  const close = useCallback(() => {
    setTarget(null)
    setError(null)
    if (tried.current) void refetch()
  }, [refetch])

  const confirm = useCallback(async () => {
    if (!target || !uid || inFlight.current) return
    inFlight.current = true
    tried.current = true
    setSaving(true)
    setError(null)
    const r = await undoActivityEvent({ eventId: target.id, uid, idempotencyKey: key.current })
    inFlight.current = false
    setSaving(false)
    if (r.ok) {
      setTarget(null)
      toast.show({ kind: 'done', message: 'Cambio deshecho.' })
      void refetch()
      return
    }
    setError(r.message)
    // Answered by the server: the next try is a new request.
    if (r.code !== 'error') key.current = newIdempotencyKey()
    if (FINAL_REFUSALS.has(r.code)) setBlocked((b) => new Set(b).add(target.id))
  }, [target, uid, toast, refetch])

  return { target, saving, error, blocked, open, close, confirm }
}

/** The rows themselves — no data fetching, so it can be drawn from any source. */
export function ActivityRows({ events, names, myUid, onUndo, blocked }: {
  events: ActivityEvent[]
  names: Record<string, ListingName>
  myUid: string | null
  /** Without it the rows have no DESHACER. */
  onUndo?: (e: ActivityEvent) => void
  /** Rows the server already refused to undo during this visit. */
  blocked?: ReadonlySet<string>
}) {
  const now = new Date()
  return (
    <ul className="flex flex-col gap-3" aria-label="Actividad">
      {events.map((e) => (
        <ActivityItem
          key={e.id}
          event={e}
          myUid={myUid}
          listing={e.target ? names[e.target.id] : undefined}
          onUndo={onUndo && canUndo(e, myUid, now) && !blocked?.has(e.id) ? () => onUndo(e) : undefined}
        />
      ))}
    </ul>
  )
}

// Status chip: Gotham Medium uppercase, brand tokens only (every label passes
// 4.5:1 on its tint, as the payment chips).
const TONE: Record<ResultTone, string> = {
  success: 'bg-success/10 text-success',
  danger: 'bg-error/10 text-error-strong',
  pending: 'bg-accent/40 text-ink',
  muted: 'bg-surface-muted text-text-secondary',
}

function ActivityItem({ event, myUid, listing, onUndo }: { event: ActivityEvent; myUid: string | null; listing?: ListingName; onUndo?: () => void }) {
  const result = resultDisplay(event)
  const changes = changesOf(event)
  const via = viaLabel(event.via)
  const who = whoLabel(event, myUid)

  return (
    <li className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-lg font-normal leading-6 text-ink">{titleFor(event)}</h2>
          {event.target?.kind === 'listing' && (
            listing?.found ? (
              <Link
                to={`/property/${event.target.id}`}
                className="mt-0.5 inline-block text-[15px] font-medium text-secondary underline-offset-2 hover:underline"
              >
                {listing.label}
              </Link>
            ) : (
              <p className="mt-0.5 text-[15px] text-ink-secondary">{listing?.label ?? 'Publicación'}</p>
            )
          )}
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 font-sans text-xs font-medium uppercase tracking-[0.5px] ${TONE[result.tone]}`}>
          {result.label}
        </span>
      </div>

      <p className="mt-2 text-sm text-ink-secondary">{via ? `${who} · ${via}` : who}</p>

      {result.detail && <p className="mt-2 text-sm text-error-strong">{result.detail}</p>}

      {changes.length > 0 && (
        <dl className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
          {changes.map((c) => (
            <div key={c.field}>
              <dt className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{c.label}</dt>
              {c.hidden ? (
                <dd className="mt-1 text-sm text-ink-secondary">{c.hiddenNote}</dd>
              ) : (
              <dd className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-surface-muted px-3 py-2">
                  <span className="block font-sans text-[11px] font-medium uppercase tracking-wide text-ink-tertiary">Antes</span>
                  <span className="block break-words text-sm text-ink">{c.before}</span>
                </div>
                <div className="rounded-lg bg-green-soft px-3 py-2">
                  <span className="block font-sans text-[11px] font-medium uppercase tracking-wide text-green-d">Ahora</span>
                  <span className="block break-words text-sm text-ink">{c.after}</span>
                </div>
              </dd>
              )}
            </div>
          ))}
        </dl>
      )}

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="font-serif text-xs font-light italic text-ink-tertiary">{whenLabel(event.at)}</p>
        <UndoSlot event={event} onUndo={onUndo} />
      </div>
    </li>
  )
}

/**
 * DESHACER (F-05, spec 05 §4) — only on rows the server can undo (canUndo:
 * applied, possible, not undone, inside the window, a kind it reverses
 * today). Whether someone edited the listing since is the server's to say; it
 * answers with its own Spanish sentence in the confirm window.
 */
function UndoSlot({ event, onUndo }: { event: ActivityEvent; onUndo?: () => void }) {
  return (
    // -mr-2: the ghost button's own padding, so its word lines up with the card's edge.
    <span data-undo-slot={event.id} className="-mr-2 shrink-0">
      {onUndo && (
        <Button variant="ghost" size="sm" onClick={onUndo}>
          Deshacer
        </Button>
      )}
    </span>
  )
}
