// IA-24 — Equipo → Conexiones de IA (concept w-ia-agency, w-ia-agency-disconnect). The administradora sees the connections
// that act on the inmobiliaria's properties, never anyone's personal ones, and pauses, resumes or disconnects any of them.
// The state and every refusal are the server's; the page re-reads after each change and shows nothing it did not confirm.
import { useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ChevronRight, SlidersHorizontal, UserMinus } from 'lucide-react'
import { ConfirmDialog, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import NotFoundPage from '@/pages/NotFoundPage'
import { toneOf } from '@/app/features/aiConnections/aiConnectionsModel'
import { BTN_OUTLINE, CARD, StateChip } from '@/app/features/aiConnections/ConnectionsParts'
import EquipoPills from './EquipoPills'
import { AI_POLICY_PATH, aiTeamConnectionPath } from './aiTeamPaths'
import { leaverNotice, propsLine, publicationsLine, teamActions, whoLine, type RoleMap, type TeamRow } from './aiTeamModel'
import { changeTeamConnection, type TeamChange } from './aiTeamService'
import { TEAM_DISCONNECT, TEAM_PAGE } from './aiTeamWords'
import { useAdminInmobiliaria, useTeamConnections } from './useAiTeam'

export const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const firstName = (n: string | null) => (n ?? '').split(' ')[0] || 'la persona'

export default function AiTeamPage() {
  return <ToastProvider><TeamList /></ToastProvider>
}

function Initials({ name }: { name: string }) {
  const t = name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
  return <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-green-soft font-sans text-sm font-medium text-secondary">{t || '·'}</span>
}

function TeamList() {
  const admin = useAdminInmobiliaria()
  const location = useLocation()
  const inmId = admin.kind === 'admin' ? admin.inmId : null
  const { state, reload } = useTeamConnections(inmId)
  const toast = useToast()
  const [asking, setAsking] = useState<TeamRow | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)
  useSetPageMeta({ title: 'Equipo' })

  if (admin.kind === 'off') return <NotFoundPage />
  if (admin.kind === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (admin.kind === 'signedOut') return <Navigate to="/app/login" state={{ from: location }} replace />
  if (admin.kind === 'notAdmin') return <Navigate to="/app/profile" replace />

  async function change(row: TeamRow, kind: TeamChange) {
    if (!inmId || busy || inFlight.current) return
    inFlight.current = true
    setBusy(row.connectionId); setError(null)
    const r = await changeTeamConnection(inmId, row.connectionId, kind)
    inFlight.current = false
    setBusy(null)
    if (!r.ok) { setError(r.message); if (kind !== 'teamRevoke') toast.show({ kind: 'error', message: r.message }); return }
    setAsking(null)
    toast.show({ kind: 'done', message: kind === 'teamPause' ? TEAM_PAGE.paused(row.providerName) : kind === 'teamResume' ? TEAM_PAGE.resumed(row.providerName) : TEAM_PAGE.disconnected(row.providerName) })
    await reload()
  }

  const read = state.kind === 'ready' ? state.read : null
  const roles: RoleMap = state.kind === 'ready' ? state.roles : new Map()
  const notice = read ? leaverNotice(read.rows, roles, read.inmName) : null

  return (
    <div className={PAGE}>
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="sr-only">Conexiones de IA del equipo</span><EquipoPills active="ai" /></div>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-xl font-sans text-[15px] leading-[22px] text-ink-secondary">{TEAM_PAGE.intro}</p>
        <Link to={AI_POLICY_PATH} className={`${BTN_OUTLINE} gap-2`}><SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />{TEAM_PAGE.policy}</Link>
      </div>

      {state.kind === 'loading' && <div className="mt-8 flex justify-center"><Spinner size="lg" /></div>}
      {state.kind === 'failed' && (
        <div role="alert" className={`${CARD} mt-4 px-5 py-5`}>
          <p className="font-sans text-[15px] text-ink">{TEAM_PAGE.loadFailed}</p>
          <button type="button" className={`${BTN_OUTLINE} mt-3`} onClick={() => void reload()}>{TEAM_PAGE.retry}</button>
        </div>
      )}
      {notice && (
        <p role="status" className="mt-4 flex items-start gap-3 rounded-2xl bg-yellow-soft px-4 py-3 font-sans text-[15px] leading-[22px] text-ink">
          <UserMinus className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />{notice}
        </p>
      )}
      {read && read.rows.length === 0 && <p className={`${CARD} mt-4 px-5 py-6 font-sans text-[15px] text-ink-secondary`}>{TEAM_PAGE.empty}</p>}
      {read && read.rows.length > 0 && (
        <>
          <div className={`${CARD} mt-4 overflow-hidden`}>
            <div className="hidden grid-cols-[1.1fr_1.3fr_1.7fr_0.9fr_1.5fr_24px] gap-x-4 border-b border-border px-5 py-3 font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary lg:grid" aria-hidden="true">
              <span>{TEAM_PAGE.colConnection}</span><span>{TEAM_PAGE.colStarted}</span><span>{TEAM_PAGE.colProps}</span><span>{TEAM_PAGE.colState}</span><span>{TEAM_PAGE.colActions}</span><span />
            </div>
            <ul>
              {read.rows.map((r) => <TeamRowView key={r.connectionId} row={r} roles={roles} busy={busy === r.connectionId} onPause={() => void change(r, 'teamPause')} onResume={() => void change(r, 'teamResume')} onDisconnect={() => { setError(null); setAsking(r) }} />)}
            </ul>
          </div>
          <p className="mt-3 font-sans text-[14px] text-ink-secondary">{TEAM_PAGE.tapHint}</p>
        </>
      )}

      <ConfirmDialog
        open={asking !== null} even title={asking ? TEAM_DISCONNECT.title(firstName(asking.memberName)) : ''}
        body={asking ? TEAM_DISCONNECT.body(asking.providerName, read?.inmName || 'la inmobiliaria', firstName(asking.memberName)) : undefined}
        confirmLabel={TEAM_DISCONNECT.confirm} cancelLabel={TEAM_DISCONNECT.cancel} saving={busy !== null} error={error}
        onConfirm={() => asking && void change(asking, 'teamRevoke')} onCancel={() => setAsking(null)}
      />
    </div>
  )
}

function TeamRowView({ row, roles, busy, onPause, onResume, onDisconnect }: {
  row: TeamRow; roles: RoleMap; busy: boolean; onPause: () => void; onResume: () => void; onDisconnect: () => void
}) {
  const who = whoLine(row, roles)
  const a = teamActions(row)
  const second = row.status === 'paused' ? (row.pausedBy === 'admin' ? TEAM_PAGE.pausedByAdmin : TEAM_PAGE.pausedByPerson) : publicationsLine(row)
  const link = 'inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-md disabled:opacity-50'
  return (
    <li className={`grid items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3 last:border-b-0 lg:grid-cols-[1.1fr_1.3fr_1.7fr_0.9fr_1.5fr_24px] ${row.status === 'paused' ? 'bg-surface-muted/40' : ''}`}>
      <span className="flex items-center gap-2 font-serif text-[19px] font-normal text-ink">
        {row.status === 'revoked' ? row.providerName : <Link to={aiTeamConnectionPath(row.connectionId)} className="rounded-md hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">{row.providerName}</Link>}
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <Initials name={who.name} />
        <span className="min-w-0"><span className="block truncate font-sans text-[15px] font-medium text-ink">{who.name}</span>{who.sub && <span className="block font-sans text-[13px] text-ink-secondary">{who.sub}</span>}</span>
      </span>
      <span className="min-w-0 font-sans text-[15px] text-ink">{propsLine(row)}{second && <span className="block font-sans text-[13px] text-ink-secondary">{second}</span>}</span>
      <span><StateChip tone={toneOf(row.status)} dot={row.status === 'active'}>{row.label}</StateChip></span>
      <span className="flex flex-wrap items-center gap-x-1">
        {a.pause && <button type="button" className={link} disabled={busy} onClick={onPause}>{TEAM_PAGE.pause}</button>}
        {a.resume && <button type="button" className={link} disabled={busy} onClick={onResume}>{TEAM_PAGE.resume}</button>}
        {(a.pause || a.resume) && a.disconnect && <span aria-hidden="true" className="text-ink-secondary">·</span>}
        {a.disconnect && <button type="button" className={link} disabled={busy} onClick={onDisconnect}>{TEAM_PAGE.disconnect}</button>}
        {!a.pause && !a.resume && !a.disconnect && <span aria-label="Sin acciones" className="text-ink-secondary">—</span>}
      </span>
      {row.status === 'revoked' ? <span className="hidden lg:block" /> : (
        <Link to={aiTeamConnectionPath(row.connectionId)} aria-label={`Ver la conexión de ${who.name}`} className="hidden justify-self-end text-ink-tertiary lg:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-md">
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </Link>
      )}
    </li>
  )
}
