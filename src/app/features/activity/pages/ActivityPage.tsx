// F-03b — a plain Actividad list on the website (platform spec 05 §1), so the
// command spine can be tried before the designed Actividad screens
// (IA-32/IA-35). Read-only for now: Deshacer (F-05) plugs into <UndoSlot>.
//
// Behind the website switch `activityList` (config/capabilities; missing =
// off, so production never shows it until someone turns it on). The rows
// themselves are behind the `activityRead` RULES flag (config/rulesFlags):
// with that flag off the read is refused and the page says the list is not
// available yet.
import { useEffect } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { History } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { EmptyState, PageSkeleton } from '@/app/components/ui'
import { useListingNames, useMyActivity, type ListingName } from '../hooks/useMyActivity'
import {
  changesOf,
  titleFor,
  resultDisplay,
  viaLabel,
  whenLabel,
  whoLabel,
  type ActivityEvent,
  type ResultTone,
} from '../lib/activityDisplay'

export const ACTIVITY_SWITCH = 'activityList'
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
  return <ActivityList />
}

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
        <ActivityRows events={data} names={names} myUid={uid} />
      )}
    </div>
  )
}

/** The rows themselves — no data fetching, so it can be drawn from any source. */
export function ActivityRows({ events, names, myUid }: { events: ActivityEvent[]; names: Record<string, ListingName>; myUid: string | null }) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Actividad">
      {events.map((e) => (
        <ActivityItem key={e.id} event={e} myUid={myUid} listing={e.target ? names[e.target.id] : undefined} />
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

function ActivityItem({ event, myUid, listing }: { event: ActivityEvent; myUid: string | null; listing?: ListingName }) {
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
                <dd className="mt-1 text-sm text-ink-secondary">
                  Cambió. No se muestra porque la ubicación de esta publicación está oculta.
                </dd>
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
        <UndoSlot event={event} />
      </div>
    </li>
  )
}

/**
 * ─── DESHACER SLOT (F-05) ───────────────────────────────────────────────
 * F-05 (undo through the command gateway) is being built separately. When it
 * lands, this renders the DESHACER button for rows where `event.undo.possible`
 * is true and the window is open, calling the gateway's `undo` command with
 * `event.id`, and shows the gateway's Spanish refusal ("editado desde otro
 * dispositivo") when it is refused (spec 05 §4). Until then it renders an
 * empty marker so the layout and the tests already have its place.
 */
function UndoSlot({ event }: { event: ActivityEvent }) {
  return <span data-undo-slot={event.id} />
}
