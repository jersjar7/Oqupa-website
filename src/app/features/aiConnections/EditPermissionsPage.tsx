import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BackLink, Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { ModeLegend, OnlyYouBox, PermissionTable } from '@/app/features/aiConsent/ConsentParts'
import { buildGrant, tapMode, type GrantMode } from '@/app/features/aiConsent/consentModel'
import { EDIT_PERMISSIONS as W, DETAIL } from './aiConnectionsWords'
import { canEditGrant, groupNote, modesInfo, modesWiden, resourceOfGrant, rowsFor, type ConnectionRow, type GrantRead } from './aiConnectionsModel'
import { updateGrant } from './aiConnectionsService'
import { BTN_MAIN, BTN_OFF, BTN_QUIET } from './ConnectionsParts'
import { useConnectionGrant } from './useConnectionGrant'

export const connectionDetailPath = (id: string) => `${AI_CONNECTIONS_PATH}/${id}`

/** What the edit pages tell the detail page to say once (a toast), through the navigation state. */
export type Notice = { notice: 'permissions' | 'permissions-ask' | 'properties' | 'properties-ask' }

/**
 * Cambiar permisos (w-ia-edit): the consent page's own table inside Ajustes. Taking a permission away applies at
 * once; adding one makes the AI be accepted again (the server marks the connection «Volver a autorizar»).
 */
export default function EditPermissionsPage() {
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const { id = '' } = useParams()
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ready } = useAccountContext()
  const location = useLocation()
  const uid = aiOn === true && firebaseUser ? firebaseUser.uid : null
  const loaded = useConnectionGrant(uid, id)

  if (aiOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || !isInitialized || !ready || loaded.kind === 'loading') {
    return <AjustesShell activeTo={AI_CONNECTIONS_PATH}><div className="flex justify-center py-10"><Spinner size="lg" /></div></AjustesShell>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />
  if (loaded.kind === 'missing' || !canEditGrant(loaded.row.status)) return <Navigate to={loaded.kind === 'ready' ? connectionDetailPath(id) : AI_CONNECTIONS_PATH} replace />
  return <Editor key={`${id}-${loaded.grant.grantVersion}`} uid={firebaseUser.uid} row={loaded.row} read={loaded.grant} />
}

function Editor({ uid, row, read }: { uid: string; row: ConnectionRow; read: GrantRead }) {
  const navigate = useNavigate()
  const company = row.account === 'company'
  const rows = useMemo(() => rowsFor(company), [company])
  const [modes, setModes] = useState<Record<string, GrantMode>>(read.grant.groups)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { document.title = 'Conexiones de IA - Oqupa' }, [])
  const back = connectionDetailPath(row.connectionId!)

  async function save() {
    if (busy) return
    setBusy(true); setError(null)
    const r = await updateGrant(uid, row.connectionId!, buildGrant(modes, resourceOfGrant(read.grant.resources)), read.grantVersion)
    setBusy(false)
    if (!r.ok) { setError(r.code === 'stale' ? W.stale : r.code === 'invalid' || r.code === 'grant' ? W.invalid : r.message || W.failed); return }
    const state: Notice = { notice: r.value.needsReconsent || modesWiden(modes, read.grant.groups) ? 'permissions-ask' : 'permissions' }
    navigate(back, { state })
  }

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <BackLink to={back}>{W.back(row.providerName)}</BackLink>
      <h2 className="mt-1 font-serif text-[22px] font-normal leading-[28px] text-ink">{W.title(row.providerName)}</h2>
      <p className="mt-0.5 font-sans text-[13px] text-ink-secondary">{W.sub}</p>
      <div className="mt-4">
        <PermissionTable rows={rows} modes={modes} modesInfo={(g) => modesInfo(g, read.policy)} groupNote={groupNote}
          onTap={(g, info, mode) => setModes((s) => ({ ...s, [g]: tapMode(info, s[g] ?? 'none', mode) }))} />
      </div>
      <ModeLegend />
      <OnlyYouBox />
      {error && <p role="alert" className="mt-4 font-sans text-[15px] text-error-strong">{error}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-sans text-[13px] text-ink-secondary">{W.footer}</p>
        <div className="flex items-center gap-2">
          <button type="button" className={BTN_QUIET} onClick={() => navigate(back)} disabled={busy}>{W.cancel}</button>
          {busy
            ? <button type="button" className={BTN_OFF} disabled aria-disabled="true">{W.saving}</button>
            : <button type="button" className={BTN_MAIN} onClick={() => void save()}>{W.save}</button>}
        </div>
      </div>
      <span className="sr-only">{DETAIL.canDoTitle}</span>
    </AjustesShell>
  )
}
