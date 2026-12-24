import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Ban, Building2, Clock, Pause, TriangleAlert } from 'lucide-react'
import { BackLink, ConfirmDialog, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { ACTIVITY_SWITCH } from '@/app/features/activity/activitySwitch'
import { useMyActivity } from '@/app/features/activity/hooks/useMyActivity'
import { rateLimitedNow } from '@/app/features/aiActivity/aiActivityModel'
import { RATE } from '@/app/features/aiActivity/aiActivityWords'
import { titleFor } from '@/app/features/activity/lib/activityDisplay'
import { OnlyYouBox, PermissionTable } from '@/app/features/aiConsent/ConsentParts'
import type { GrantMode } from '@/app/features/aiConsent/consentModel'
import AddConnectionSheet from './AddConnectionSheet'
import { DETAIL as W, DISCONNECT, EDIT_PERMISSIONS, EDIT_PROPERTIES, PAUSE } from './aiConnectionsWords'
import {
  canEditGrant, detailActions, factsOf, longDay, modesInfo, propertiesText, roleLine, rowAccountLine, shortDay, splitGroups, toneOf, whenWords,
  type ConnectionRow, type GrantRead,
} from './aiConnectionsModel'
import { changeConnection, readGrant } from './aiConnectionsService'
import { BTN_DANGER, BTN_MAIN, BTN_OUTLINE, CARD, ProviderTitle, StateChip, TextLink } from './ConnectionsParts'
import { useConnections } from './useConnections'

const NOTICES: Record<string, string> = {
  permissions: EDIT_PERMISSIONS.saved,
  'permissions-ask': `${EDIT_PERMISSIONS.saved} ${EDIT_PERMISSIONS.savedAsk('tu IA')}`,
  properties: EDIT_PROPERTIES.saved,
  'properties-ask': `${EDIT_PROPERTIES.saved} ${EDIT_PERMISSIONS.savedAsk('tu IA')}`,
}

/** Only a working (or paused, as drawn) connection «puede hacer»; an ended one only had it. */
const TITLE_BY_STATE: Partial<Record<ConnectionRow['status'], string>> = {
  role_changed: W.hadTitle, revoked: W.hadTitle, expired: W.grantedTitle, suspended: W.grantedTitle,
}

export const editPermissionsPath = (id: string) => `${AI_CONNECTIONS_PATH}/${id}/permisos`
export const editPropertiesPath = (id: string) => `${AI_CONNECTIONS_PATH}/${id}/propiedades`

/**
 * One connection (w-ia-detail, w-ia-paused, w-ia-reauth, w-ia-role): its state, what it may do, what it covers,
 * Pausar / Reanudar / Desconectar. The state decides the banner and the buttons (b-ia-states); the server decides
 * everything else, and a refusal is shown as its own Spanish message.
 */
export default function ConnectionDetailPage() {
  return <ToastProvider><Detail /></ToastProvider>
}

function Detail() {
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const activityOn = useCapabilitySwitch(ACTIVITY_SWITCH)
  const { id = '' } = useParams()
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ctx, ready } = useAccountContext()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const uid = aiOn === true && firebaseUser ? firebaseUser.uid : null
  const { state, reload } = useConnections(uid)
  const [grant, setGrant] = useState<GrantRead | null | 'failed'>(null)
  const [asking, setAsking] = useState<'pause' | 'disconnect' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reauth, setReauth] = useState(false)

  const row = state.kind === 'ready' ? state.rows.find((r) => r.connectionId === id) ?? null : null
  const loadGrant = useCallback(async () => {
    if (!uid || !id) return
    const g = await readGrant(uid, id)
    setGrant(g.ok ? g.value : 'failed')
  }, [uid, id])
  useEffect(() => { setGrant(null); void loadGrant() }, [loadGrant])
  const activity = useMyActivity(uid, activityOn && row?.account === 'personal')

  // What the page before (Cambiar permisos / propiedades) asked this one to say, once.
  const notice = (location.state as { notice?: string } | null)?.notice
  useEffect(() => {
    if (!notice) return
    const message = NOTICES[notice]
    if (message) toast.show({ kind: 'done', message })
    navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice])

  useEffect(() => { document.title = `${W.back} - Oqupa` }, [])

  if (aiOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || !isInitialized || !ready) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  const facts = factsOf(ctx)
  const back = <BackLink to={AI_CONNECTIONS_PATH}>{W.back}</BackLink>

  if (state.kind === 'loading') return <AjustesShell activeTo={AI_CONNECTIONS_PATH}><div className="flex justify-center py-10"><Spinner size="lg" /></div></AjustesShell>
  if (state.kind === 'failed' || !row) {
    return (
      <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
        {back}
        <p role="alert" className="mt-4 font-sans text-[15px] text-ink">{state.kind === 'failed' ? state.message : W.notFound}</p>
      </AjustesShell>
    )
  }

  const actions = detailActions(row)
  const where = row.account === 'company' ? rowAccountLineName(row, facts) : DISCONNECT.yourAccount
  const grantOk = grant && grant !== 'failed' ? grant : null
  const company = row.account === 'company'
  const dim = row.status !== 'active' && row.status !== 'provider_unavailable'

  async function change(kind: 'pause' | 'resume' | 'revoke') {
    if (!uid || !row?.connectionId || busy) return
    setBusy(true); setError(null)
    const r = await changeConnection(uid, row.connectionId, kind)
    setBusy(false)
    if (!r.ok) { setError(r.message || (kind === 'resume' ? PAUSE.resumeFailed : kind === 'pause' ? PAUSE.failed : DISCONNECT.failed)); return }
    setAsking(null)
    if (kind === 'revoke') {
      toast.show({ kind: 'done', message: DISCONNECT.done(row.providerName) })
      navigate(AI_CONNECTIONS_PATH)
      return
    }
    toast.show({ kind: 'done', message: kind === 'pause' ? PAUSE.done(row.providerName) : PAUSE.resumed(row.providerName) })
    await reload(); await loadGrant()
  }

  // Actividad rows name the provider, not the connection: with two of the same AI they could be either's, so none is shown.
  const sameProvider = state.kind === 'ready' ? state.rows.filter((r) => r.connectionId && r.provider === row.provider).length : 0
  // IA-32 (w-ia-ratelimit): her AI's newest refusal is «Demasiados pedidos seguidos», a moment ago: it waits a few minutes and comes back alone.
  const limited = row.status === 'active' && sameProvider === 1 && !!activity.data && rateLimitedNow(activity.data, row.provider, Date.now())
  const ai = sameProvider === 1 ? activity.data?.filter((e) => e.actor.kind === 'ai' && (e.actor.client ?? '').toLowerCase() === row.provider).slice(0, 2) ?? [] : []

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      {back}
      <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="m-0"><ProviderTitle name={row.providerName} size="page" /></h2>
            <StateChip tone={limited ? 'warn' : toneOf(row.status)} dot={row.status === 'active' && !limited}>{limited ? RATE.chip : row.label}</StateChip>
          </div>
          <p className="mt-1 font-sans text-[13px] text-ink-secondary">
            {rowAccountLine(row, facts)} · {W.connectedOn(longDay(row.createdAtMs))}
          </p>
        </div>
        <div className="ml-auto flex flex-none flex-wrap gap-2">
          {actions.main === 'pause' && <button type="button" className={BTN_OUTLINE} onClick={() => { setError(null); setAsking('pause') }}>{W.pause}</button>}
          {actions.main === 'resume' && <button type="button" className={BTN_MAIN} disabled={busy} onClick={() => void change('resume')}>{W.resume}</button>}
          {actions.main === 'reauth' && <button type="button" className={BTN_MAIN} onClick={() => setReauth(true)}>{W.reauth}</button>}
          {actions.disconnect && <button type="button" className={BTN_DANGER} onClick={() => { setError(null); setAsking('disconnect') }}>{W.disconnect}</button>}
        </div>
      </div>

      {error && asking === null && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{error}</p>}
      {limited && (
        <div role="status" className="mt-4 flex items-start gap-3 rounded-2xl bg-yellow-soft px-4 py-3">
          <Clock className="mt-0.5 h-5 w-5 flex-none text-ink" aria-hidden="true" />
          <div className="min-w-0 font-sans text-[14px] leading-[20px] text-ink"><p className="font-medium">{RATE.title}</p><p>{RATE.line}</p></div>
        </div>
      )}
      <StateBanner row={row} />

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="flex min-w-0 flex-col gap-3">
          <section className={`${CARD} px-4 py-4 sm:px-5`} aria-labelledby="ai-can-do">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h3 id="ai-can-do" className="font-serif text-[18px] font-normal leading-[24px] text-ink">{TITLE_BY_STATE[row.status] ?? W.canDoTitle}</h3>
              {canEditGrant(row.status) && grantOk && <TextLink to={editPermissionsPath(row.connectionId!)}>{W.changePermissions}</TextLink>}
            </div>
            {grant === null && <div className="py-6"><Spinner size="md" /></div>}
            {grant === 'failed' && <p role="alert" className="mt-2 font-sans text-[15px] text-ink-secondary">{W.loadFailed}</p>}
            {grantOk && <CanDo grant={grantOk} company={company} muted={dim} />}
          </section>
          <OnlyYouBox className="" />
        </div>

        <aside className="flex min-w-0 flex-col gap-3">
          <section className={`${CARD} px-4 py-4`} aria-labelledby="ai-props">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h3 id="ai-props" className="font-serif text-[18px] font-normal leading-[24px] text-ink">{W.propsTitle}</h3>
              {canEditGrant(row.status) && grantOk && <TextLink to={editPropertiesPath(row.connectionId!)}>{W.change}</TextLink>}
            </div>
            <p className="mt-1 flex items-start gap-2 font-sans text-[14px] leading-[20px] text-ink">
              <Building2 className="mt-0.5 h-4 w-4 flex-none text-secondary" aria-hidden="true" />
              <span>{propertiesText(row, grantOk?.grant ?? null, facts)}</span>
            </p>
            <p className="mt-1 font-sans text-[13px] text-ink-secondary">
              {row.status === 'role_changed' ? W.lostAccess : row.expiresAtMs ? W.expires(longDay(row.expiresAtMs)) : ''}
            </p>
          </section>
          <section className={`${CARD} px-4 py-4`} aria-labelledby="ai-limits">
            <h3 id="ai-limits" className="font-serif text-[18px] font-normal leading-[24px] text-ink">{W.limitsTitle}</h3>
            {roleLine(row, facts) && (
              <dl className="mt-2 font-sans text-[14px]">
                <div className="flex items-center justify-between gap-3 border-b border-border py-2">
                  <dt className="text-ink-secondary">{W.role}</dt>
                  <dd className="font-medium text-ink">{roleLine(row, facts)}</dd>
                </div>
              </dl>
            )}
            <p className="mt-2 font-sans text-[13px] text-ink-secondary">{W.never}</p>
          </section>
          <section className={`${CARD} px-4 py-4`} aria-labelledby="ai-last">
            <h3 id="ai-last" className="font-serif text-[18px] font-normal leading-[24px] text-ink">{W.activityTitle}</h3>
            {ai.length > 0 ? (
              <ul className="mt-2 font-sans text-[14px]">
                {ai.map((e) => (
                  <li key={e.id} className="flex gap-3 border-b border-border py-2 last:border-b-0">
                    <span className="w-12 flex-none text-ink-secondary">{e.at ? shortDay(e.at.getTime()) : '—'}</span>
                    <span className="min-w-0 text-ink">{titleFor(e)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 font-sans text-[14px] text-ink-secondary">{row.lastUsedAtMs ? `Última vez: ${whenWords(row.lastUsedAtMs, Date.now())}` : 'Todavía no hizo nada.'}</p>
            )}
            {activityOn && <p className="mt-1"><TextLink to="/app/actividad">{W.seeAll}</TextLink></p>}
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={asking === 'pause'} even tone="main" title={PAUSE.title(row.providerName)} body={PAUSE.body(row.providerName, where)}
        confirmLabel={PAUSE.confirm} saving={busy} error={error} onConfirm={() => void change('pause')} onCancel={() => setAsking(null)}
      />
      <ConfirmDialog
        open={asking === 'disconnect'} even title={DISCONNECT.title(row.providerName)}
        body={<><span className="block">{DISCONNECT.body(row.providerName, where)}</span><span className="mt-3 block">{DISCONNECT.again}</span></>}
        confirmLabel={DISCONNECT.confirm} saving={busy} error={error} onConfirm={() => void change('revoke')} onCancel={() => setAsking(null)}
      />
      <AddConnectionSheet open={reauth} initial={row.provider} onClose={() => setReauth(false)} />
    </AjustesShell>
  )
}

function rowAccountLineName(row: ConnectionRow, facts: ReturnType<typeof factsOf>): string {
  // «Sol del Norte» without the role, for «… en Sol del Norte».
  return rowAccountLine(row, facts).split(' · ')[0] ?? DISCONNECT.yourAccount
}

/** «Lo que puede hacer»: the groups she gave, then what it has no permission for. */
function CanDo({ grant, company, muted }: { grant: GrantRead; company: boolean; muted: boolean }) {
  const { held, notHeld } = splitGroups(company, grant.grant.groups)
  // What it can do now is what the server lets through (her grant, capped by her inmobiliaria's policy), not only what she once chose.
  const modes: Record<string, GrantMode> = grant.effective
  return (
    <div className="mt-1">
      {held.length > 0
        ? <div className="-mx-3 sm:-mx-4"><PermissionTable rows={held} modes={modes} modesInfo={(g) => modesInfo(g, grant.policy)} readOnly muted={muted} flat /></div>
        : <p className="mt-2 font-sans text-[15px] text-ink-secondary">{W.nothingYet}</p>}
      {notHeld.length > 0 && (
        <p className="mt-2 flex items-start gap-2 border-t border-border pt-3 font-sans text-[13px] leading-[19px] text-ink-secondary">
          <Ban className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          <span><strong className="font-medium text-ink">{W.noPermission}</strong> {notHeld.map((r) => r.label).join(' · ')}</span>
        </p>
      )}
    </div>
  )
}

/** The line across the top of a connection that is not simply working. */
function StateBanner({ row }: { row: ConnectionRow }) {
  const day = row.statusAtMs ? longDay(row.statusAtMs) : '—'
  let title: string | null = null
  let line: string | null = null
  let tone: 'grey' | 'yellow' = 'yellow'
  let Icon = TriangleAlert
  switch (row.status) {
    case 'paused':
      title = W.paused(day); line = row.pausedBy === 'admin' ? W.adminPaused : W.pausedLine; tone = 'grey'; Icon = Pause; break
    case 'reauth_needed': title = W.reauthTitle(row.providerName); line = W.reauthLine; break
    case 'role_changed': title = row.statusReason ?? row.line; line = W.roleLine(row.providerName); break
    case 'expired': title = W.expiredTitle(row.expiresAtMs ? longDay(row.expiresAtMs) : day); line = W.expiredLine; tone = 'grey'; Icon = Ban; break
    case 'revoked': case 'suspended': case 'provider_unavailable': title = row.label; line = row.statusReason ?? row.line; tone = row.status === 'revoked' ? 'grey' : 'yellow'; break
    default: return null
  }
  return (
    <div role="status" className={`mt-4 flex items-start gap-3 rounded-2xl px-4 py-3 ${tone === 'grey' ? 'bg-surface-muted' : 'bg-yellow-soft'}`}>
      <Icon className="mt-0.5 h-5 w-5 flex-none text-ink" aria-hidden="true" />
      <div className="min-w-0 font-sans text-[14px] leading-[20px] text-ink">
        <p className="font-medium">{title}</p>
        <p>{line}</p>
        {row.status === 'provider_unavailable' && row.statusUrl && (
          <a href={row.statusUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-secondary underline underline-offset-[3px]">{W.providerStatus}</a>
        )}
        {row.status === 'suspended' && <Link to="/app/ayuda" className="font-medium text-secondary underline underline-offset-[3px]">Hablar con soporte</Link>}
      </div>
    </div>
  )
}
