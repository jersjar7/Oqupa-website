// IA-24 — one company connection, read-only (concept w-ia-agency-detail): what it may do in the inmobiliaria, its last use,
// and Pausar / Reanudar / Desconectar. Never the person's other connections: the server answers only this inmobiliaria's.
import { useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { EyeOff, Pause } from 'lucide-react'
import { BackLink, ConfirmDialog, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import NotFoundPage from '@/pages/NotFoundPage'
import { PermissionTable } from '@/app/features/aiConsent/ConsentParts'
import type { GrantMode } from '@/app/features/aiConsent/consentModel'
import { modesInfo, rowsFor, toneOf, whenWords } from '@/app/features/aiConnections/aiConnectionsModel'
import { BTN_DANGER, BTN_MAIN, BTN_OUTLINE, CARD, ProviderTitle, StateChip, TextLink } from '@/app/features/aiConnections/ConnectionsParts'
import { AI_TEAM_PATH } from './aiTeamPaths'
import { propsLine, teamActions, whoLine } from './aiTeamModel'
import { changeTeamConnection, type TeamChange } from './aiTeamService'
import { TEAM_DETAIL as W, TEAM_DISCONNECT, TEAM_PAGE } from './aiTeamWords'
import { useAdminInmobiliaria, useTeamConnections } from './useAiTeam'
import { PAGE } from './AiTeamPage'
import EquipoPills from './EquipoPills'

const firstName = (n: string | null) => (n ?? '').split(' ')[0] || 'la persona'

export default function AiTeamDetailPage() {
  return <ToastProvider><Detail /></ToastProvider>
}

function Detail() {
  const { id = '' } = useParams()
  const admin = useAdminInmobiliaria()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const inmId = admin.kind === 'admin' ? admin.inmId : null
  const { state, reload } = useTeamConnections(inmId)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)
  useSetPageMeta({ title: 'Equipo' })

  if (admin.kind === 'off') return <NotFoundPage />
  if (admin.kind === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (admin.kind === 'signedOut') return <Navigate to="/app/login" state={{ from: location }} replace />
  if (admin.kind === 'notAdmin') return <Navigate to="/app/profile" replace />

  const back = <BackLink to={AI_TEAM_PATH}>{W.back}</BackLink>
  if (state.kind === 'loading') return <div className={PAGE}><div className="flex justify-center py-10"><Spinner size="lg" /></div></div>
  const row = state.kind === 'ready' ? state.read.rows.find((r) => r.connectionId === id) ?? null : null
  if (state.kind === 'failed' || !row || row.status === 'revoked') {
    return <div className={PAGE}>{back}<p role="alert" className="mt-4 font-sans text-[15px] text-ink">{state.kind === 'failed' ? state.message : W.notFound}</p></div>
  }

  const read = state.kind === 'ready' ? state.read : null
  const inm = read?.inmName || 'la inmobiliaria'
  const who = whoLine(row, state.kind === 'ready' ? state.roles : new Map())
  const a = teamActions(row)
  const modes: Record<string, GrantMode> = row.groups
  const held = rowsFor(true).filter((r) => (modes[r.group] ?? 'none') !== 'none')

  async function change(kind: TeamChange) {
    if (!inmId || busy || inFlight.current) return
    inFlight.current = true
    setBusy(true); setError(null)
    const r = await changeTeamConnection(inmId, id, kind)
    inFlight.current = false
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    setAsking(false)
    if (kind === 'teamRevoke') { toast.show({ kind: 'done', message: TEAM_PAGE.disconnected(row!.providerName) }); navigate(AI_TEAM_PATH); return }
    toast.show({ kind: 'done', message: kind === 'teamPause' ? TEAM_PAGE.paused(row!.providerName) : TEAM_PAGE.resumed(row!.providerName) })
    await reload()
  }

  return (
    <div className={PAGE}>
      <EquipoPills active="ai" />
      <div className="mt-5">{back}</div>
      <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="m-0"><ProviderTitle name={row.providerName} size="page" /></h2>
            <StateChip tone={toneOf(row.status)} dot={row.status === 'active'}>{row.label}</StateChip>
          </div>
          <p className="mt-1 font-sans text-[14px] text-ink-secondary">{W.startedBy(who.name, who.sub, propsLine(row))}</p>
        </div>
        <div className="ml-auto flex flex-none flex-wrap gap-2">
          {a.pause && <button type="button" className={BTN_OUTLINE} disabled={busy} onClick={() => void change('teamPause')}>{TEAM_PAGE.pause.toUpperCase()}</button>}
          {a.resume && <button type="button" className={BTN_MAIN} disabled={busy} onClick={() => void change('teamResume')}>REANUDAR</button>}
          {a.disconnect && <button type="button" className={BTN_DANGER} onClick={() => { setError(null); setAsking(true) }}>{TEAM_DISCONNECT.confirm}</button>}
        </div>
      </div>
      {error && !asking && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{error}</p>}

      {row.status === 'paused' && (
        <div role="status" className="mt-4 flex items-start gap-3 rounded-2xl bg-surface-muted px-4 py-3">
          <Pause className="mt-0.5 h-5 w-5 flex-none text-ink" aria-hidden="true" />
          <div className="font-sans text-[14px] leading-[20px] text-ink">
            <p className="font-medium">{row.pausedBy === 'admin' ? W.pausedTitle(whenWords(row.statusAtMs, Date.now()).toLowerCase()) : W.pausedByPersonTitle}</p>
            <p>{row.pausedBy === 'admin' ? W.pausedLine : W.pausedByPersonLine}</p>
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className={`${CARD} px-4 py-4 sm:px-5`} aria-labelledby="team-can">
          <h3 id="team-can" className="font-serif text-[18px] font-normal leading-[24px] text-ink">{W.can}</h3>
          {held.length > 0
            ? <div className="-mx-3 sm:-mx-4"><PermissionTable rows={held} modes={modes} modesInfo={(g) => modesInfo(g, null)} readOnly muted={row.status !== 'active'} flat /></div>
            : <p className="mt-2 font-sans text-[15px] text-ink-secondary">{W.nothing}</p>}
        </section>
        <aside className="flex min-w-0 flex-col gap-3">
          <section className={`${CARD} px-4 py-4`} aria-labelledby="team-last">
            <h3 id="team-last" className="font-serif text-[18px] font-normal leading-[24px] text-ink">{W.last}</h3>
            <p className="mt-2 font-sans text-[15px] text-ink">{row.lastUsedAtMs ? W.lastUsed(whenWords(row.lastUsedAtMs, Date.now())) : W.neverUsed}</p>
          </section>
          <p className="flex items-start gap-3 rounded-2xl bg-surface-muted px-4 py-3 font-sans text-[14px] leading-[20px] text-ink">
            <EyeOff className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />{W.privacy(inm)}
          </p>
          <TextLink to={AI_TEAM_PATH}>{W.back}</TextLink>
        </aside>
      </div>

      <ConfirmDialog
        open={asking} even title={TEAM_DISCONNECT.title(firstName(row.memberName))}
        body={TEAM_DISCONNECT.body(row.providerName, inm, firstName(row.memberName))}
        confirmLabel={TEAM_DISCONNECT.confirm} cancelLabel={TEAM_DISCONNECT.cancel} saving={busy} error={error}
        onConfirm={() => void change('teamRevoke')} onCancel={() => setAsking(false)}
      />
    </div>
  )
}
