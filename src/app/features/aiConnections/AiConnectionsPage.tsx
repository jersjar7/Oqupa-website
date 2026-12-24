import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ChevronRight, FileText, History, Moon, Inbox, Share2, ShieldCheck, type LucideIcon } from 'lucide-react'
import { Button, Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH, AI_PRIVACY_PATH } from '@/app/features/aiHelp/aiHelpWords'
import { ACTIVITY_SWITCH } from '@/app/features/activity/activitySwitch'
import AiLimitCard from '@/app/features/studioSettings/AiLimitCard'
import { studioAccountKey } from '@/app/features/studioSettings/studioSettingsService'
import { STUDIO_SETTINGS_SWITCH } from '@/app/features/studioSettings/studioSettingsWords'
import AddConnectionSheet from './AddConnectionSheet'
import { AI_CONNECTIONS_PAGE as W, EMPTY, ROW } from './aiConnectionsWords'
import { factsOf, rowAccountLine, rowAction, rowLine, toneOf, type ConnectionRow } from './aiConnectionsModel'
import { BTN_MAIN, BTN_OUTLINE, CARD, ProviderTitle, StateChip, TextLink } from './ConnectionsParts'
import { useConnections } from './useConnections'
import type { AiProvider } from '@/app/features/aiHelp/aiConnectionWords'

const HOOK_ICONS: Record<(typeof EMPTY.hooks)[number]['icon'], LucideIcon> = { share: Share2, report: FileText, inbox: Inbox, moon: Moon }

/** The detail page's address for one connection. */
export const connectionPath = (id: string) => `${AI_CONNECTIONS_PATH}/${id}`

/**
 * Ajustes → Conexiones de IA (w-ia-empty, w-ia-list). Behind `aiConnections`: off, this address is Página no
 * encontrada. The list is the server's own (aiConnection.list); every state shows its drawn name and one way on.
 */
export default function AiConnectionsPage() {
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const studioOn = useCapabilitySwitch(STUDIO_SETTINGS_SWITCH)
  const activityOn = useCapabilitySwitch(ACTIVITY_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ctx, ready } = useAccountContext()
  const location = useLocation()
  const uid = aiOn === true && firebaseUser ? firebaseUser.uid : null
  const { state, reload } = useConnections(uid)
  const [adding, setAdding] = useState<{ provider: AiProvider } | null>(null)

  useEffect(() => { if (aiOn === true) document.title = `${W.title} - Oqupa` }, [aiOn])

  if (aiOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || !isInitialized || !ready) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  const facts = factsOf(ctx)
  const rows = state.kind === 'ready' ? state.rows : []
  const empty = state.kind === 'ready' && rows.length === 0
  const now = Date.now()

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-[22px] font-normal leading-[28px] text-ink">{W.title}</h2>
          <p className="mt-0.5 font-sans text-[13px] text-ink-secondary">{W.sub}</p>
        </div>
        {state.kind === 'ready' && rows.length > 0 && (
          <button type="button" onClick={() => setAdding({ provider: 'claude' })} className={BTN_MAIN}>{W.add}</button>
        )}
      </div>

      {state.kind === 'loading' && <div className="mt-8 flex justify-center"><Spinner size="lg" /></div>}
      {state.kind === 'failed' && (
        <div role="alert" className={`${CARD} mt-4 px-5 py-5`}>
          <p className="font-sans text-[15px] text-ink">{W.loadFailed}</p>
          <div className="mt-3"><Button type="button" variant="outline" size="sm" onClick={() => void reload()}>{W.retry}</Button></div>
        </div>
      )}

      {empty && (
        <>
          <section className={`${CARD} mt-4 px-5 py-8 text-center sm:px-8`} aria-labelledby="ai-empty-title">
            <p className="flex flex-wrap items-center justify-center gap-2 font-sans text-sm font-medium text-ink-secondary" aria-label="Claude, ChatGPT y otras IA">
              <span className="rounded-full bg-surface-muted px-3 py-1">Claude</span>
              <span className="rounded-full bg-surface-muted px-3 py-1">ChatGPT</span>
            </p>
            <h3 id="ai-empty-title" className="mt-4 font-serif text-[22px] font-normal leading-[28px] text-ink">{EMPTY.title}</h3>
            <p className="mx-auto mt-2 max-w-md font-sans text-[15px] leading-[22px] text-ink-secondary">{EMPTY.body}</p>
            <button type="button" onClick={() => setAdding({ provider: 'claude' })} className={`${BTN_MAIN} mt-5`}>{W.add}</button>
            <p className="mt-3 font-sans text-[13px] text-ink-secondary">{EMPTY.free}</p>
          </section>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {EMPTY.hooks.map((h) => {
              const Icon = HOOK_ICONS[h.icon]
              return (
                <li key={h.title} className={`${CARD} flex items-start gap-3 px-4 py-4`}>
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-green-soft text-secondary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <h4 className="font-sans text-[15px] font-medium text-ink">{h.title}</h4>
                    <p className="mt-0.5 font-sans text-[14px] leading-[20px] text-ink-secondary">{h.text}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {state.kind === 'ready' && rows.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3" aria-label={W.title}>
          {rows.map((r, i) => <ConnectionListRow key={r.connectionId ?? `${r.status}-${i}`} row={r} facts={facts} now={now} onHow={(p) => setAdding({ provider: p })} />)}
        </ul>
      )}

      {studioOn && state.kind === 'ready' && (
        <div className="mt-6 max-w-2xl">
          <AiLimitCard uid={firebaseUser.uid} accountKey={studioAccountKey(ctx, firebaseUser.uid)} />
        </div>
      )}

      {activityOn && state.kind === 'ready' && rows.length > 0 && (
        <section className="mt-6" aria-labelledby="ai-does">
          <h3 id="ai-does" className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{W.doorsLabel}</h3>
          <Link to="/app/actividad" className={`${CARD} mt-2 flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-cream-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary`}>
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-green-soft text-secondary"><History className="h-5 w-5" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-sans text-[15px] font-medium text-ink">{W.activityDoor}</span>
              <span className="block font-sans text-[13px] text-ink-secondary">{W.activityDoorHint}</span>
            </span>
            <ChevronRight className="h-5 w-5 flex-none text-ink-tertiary" aria-hidden="true" />
          </Link>
        </section>
      )}

      <p className="mt-5 flex items-center gap-1">
        <ShieldCheck className="h-4 w-4 text-secondary" aria-hidden="true" />
        <TextLink to={AI_PRIVACY_PATH}>{W.privacy}</TextLink>
      </p>

      <AddConnectionSheet open={adding !== null} initial={adding?.provider} onClose={() => setAdding(null)} />
    </AjustesShell>
  )
}

function ConnectionListRow({ row, facts, now, onHow }: { row: ConnectionRow; facts: ReturnType<typeof factsOf>; now: number; onHow: (p: AiProvider) => void }) {
  const tone = toneOf(row.status)
  const action = rowAction(row)
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <ProviderTitle name={row.providerName} />
          <StateChip tone={tone} dot={row.status === 'active'}>{row.label}</StateChip>
        </span>
        <span className="font-sans text-[13px] text-ink-secondary">{rowAccountLine(row, facts)}</span>
        <span className="font-sans text-[14px] text-ink">{rowLine(row, now)}</span>
      </span>
    </>
  )
  const base = `${CARD} flex items-center gap-3 px-4 py-3.5 ${row.status === 'paused' ? '!bg-surface-muted' : ''}`
  if (row.connectionId) {
    return (
      <li>
        <Link to={connectionPath(row.connectionId)} className={`${base} min-h-[72px] hover:bg-cream-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary`}>
          {body}
          <ChevronRight className="h-5 w-5 flex-none text-ink-tertiary" aria-hidden="true" />
        </Link>
      </li>
    )
  }
  // A consent that never became a connection: nothing to open, one way on.
  return (
    <li className={`${base} flex-wrap`}>
      {body}
      {action !== 'none' && (
        <button type="button" className={BTN_OUTLINE} onClick={() => onHow(row.provider)}>
          {action === 'howToAdd' ? ROW.howToAdd : ROW.reauth}
        </button>
      )}
    </li>
  )
}
