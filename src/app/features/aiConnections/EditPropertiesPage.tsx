import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BackLink, Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext, type AccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { Choice, ListingLine } from '@/app/features/aiConsent/ConsentParts'
import { COPY } from '@/app/features/aiConsent/consentWords'
import { MAX_LISTINGS, buildGrant, resourceReady, resourcesWithin, type Resource } from '@/app/features/aiConsent/consentModel'
import { EDIT_PERMISSIONS as P, EDIT_PROPERTIES as W } from './aiConnectionsWords'
import { canEditGrant, resourceOfGrant, type ConnectionRow, type GrantRead } from './aiConnectionsModel'
import { updateGrant } from './aiConnectionsService'
import { loadChoices, type Choices } from './propertyChoices'
import { connectionDetailPath, type Notice } from './EditPermissionsPage'
import { BTN_MAIN, BTN_OFF, BTN_QUIET } from './ConnectionsParts'
import { useConnectionGrant } from './useConnectionGrant'

/**
 * Cambiar las propiedades (w-ia-edit-res): which properties the connection reaches. Narrowing applies at once;
 * reaching more makes the AI be accepted again. «Toda la inmobiliaria» is an administrator's only, and the whole
 * set is never the starting choice of a limited connection (the page opens on what she chose before).
 */
export default function EditPropertiesPage() {
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const { id = '' } = useParams()
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ctx, ready } = useAccountContext()
  const location = useLocation()
  const uid = aiOn === true && firebaseUser ? firebaseUser.uid : null
  const loaded = useConnectionGrant(uid, id)

  if (aiOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || !isInitialized || !ready || loaded.kind === 'loading') {
    return <AjustesShell activeTo={AI_CONNECTIONS_PATH}><div className="flex justify-center py-10"><Spinner size="lg" /></div></AjustesShell>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />
  if (loaded.kind === 'missing' || !canEditGrant(loaded.row.status)) return <Navigate to={loaded.kind === 'ready' ? connectionDetailPath(id) : AI_CONNECTIONS_PATH} replace />
  return <Editor key={`${id}-${loaded.grant.grantVersion}`} uid={firebaseUser.uid} ctx={ctx} row={loaded.row} read={loaded.grant} />
}

function Editor({ uid, ctx, row, read }: { uid: string; ctx: AccountContext | null; row: ConnectionRow; read: GrantRead }) {
  const navigate = useNavigate()
  const member = ctx && ctx.kind === 'member' && ctx.inmId === row.inmId ? ctx : null
  const company = row.account === 'company'
  const admin = company && member?.role === 'admin'
  const [choices, setChoices] = useState<Choices | null | 'loading'>('loading')
  const [resource, setResource] = useState<Resource>(resourceOfGrant(read.grant.resources))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const back = connectionDetailPath(row.connectionId!)
  useEffect(() => { document.title = 'Conexiones de IA - Oqupa' }, [])
  useEffect(() => {
    let alive = true
    void loadChoices({ uid, company: company && member ? { inmId: member.inmId, role: member.role } : null }).then((c) => { if (alive) setChoices(c) })
    return () => { alive = false }
  }, [uid, company, member])

  const allLabel = company ? (admin ? W.allCompany : W.allPortfolio) : W.allPersonal
  // «Toda la inmobiliaria» is drawn for an administrator only; an asesor's «all» is her portfolio.
  const list = choices && choices !== 'loading' ? choices : null
  const pickedIds = resource.kind === 'listings' ? resource.ids : []
  const pickedGroups = resource.kind === 'groups' ? resource.ids : []

  async function save() {
    if (busy || !resourceReady(resource)) return
    // Only what the page shows can be sent: an id that is no longer in her list (sold, removed, no longer hers) is dropped.
    const known = new Set((resource.kind === 'groups' ? list?.groups.map((g) => g.id) : list?.listings.map((l) => l.id)) ?? [])
    const safe: Resource = resource.kind === 'all' ? resource : { ...resource, ids: resource.ids.filter((x) => known.has(x)) }
    if (!resourceReady(safe)) { setError(P.invalid); return }
    setBusy(true); setError(null)
    const next = buildGrant(read.grant.groups, safe)
    const r = await updateGrant(uid, row.connectionId!, next, read.grantVersion)
    setBusy(false)
    if (!r.ok) { setError(r.code === 'stale' ? P.stale : r.code === 'invalid' || r.code === 'not_found' ? P.invalid : r.message || P.failed); return }
    const wider = !resourcesWithin(next.resources, read.grant.resources)
    const state: Notice = { notice: r.value.needsReconsent || wider ? 'properties-ask' : 'properties' }
    navigate(back, { state })
  }

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <BackLink to={back}>{row.providerName}</BackLink>
      <h2 className="mt-1 font-serif text-[22px] font-normal leading-[28px] text-ink">{W.title}</h2>
      <p className="mt-0.5 font-sans text-[13px] text-ink-secondary">{W.sub(row.providerName)}</p>

      {choices === 'loading' && <div className="flex justify-center py-8"><Spinner size="md" /></div>}
      {choices === null && <p role="alert" className="mt-4 font-sans text-[15px] text-error-strong">{W.loadFailed}</p>}
      {list && (
        <div role="radiogroup" aria-label={W.title} className="mt-4 flex flex-col gap-3">
          <Choice chosen={resource.kind === 'listings'} onChoose={() => setResource(resource.kind === 'listings' ? resource : { kind: 'listings', ids: [] })} title={W.pick} hint={W.pickHint} disabled={!list.listings.length}>
            {resource.kind === 'listings' && (
              <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
                {list.listings.map((l) => (
                  <li key={l.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3">
                      <input type="checkbox" className="h-5 w-5 flex-none accent-[#3A6A55]" checked={pickedIds.includes(l.id)}
                        disabled={!pickedIds.includes(l.id) && pickedIds.length >= MAX_LISTINGS}
                        onChange={(e) => setResource({ kind: 'listings', ids: e.target.checked ? [...pickedIds, l.id] : pickedIds.filter((x) => x !== l.id) })} />
                      <ListingLine l={l} bare />
                    </label>
                  </li>
                ))}
                <li className="pl-1 font-sans text-[13px] text-ink-secondary">{COPY.pickMax}</li>
              </ul>
            )}
          </Choice>
          {list.groups.length > 0 && (
            <Choice chosen={resource.kind === 'groups'} onChoose={() => setResource(resource.kind === 'groups' ? resource : { kind: 'groups', ids: [] })} title={W.group} hint={W.groupHint}>
              {resource.kind === 'groups' && (
                <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
                  {list.groups.map((g) => (
                    <li key={g.id}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-sans text-[15px] text-ink">
                        <input type="checkbox" className="h-5 w-5 flex-none accent-[#3A6A55]" checked={pickedGroups.includes(g.id)}
                          onChange={(e) => setResource({ kind: 'groups', ids: e.target.checked ? [...pickedGroups, g.id] : pickedGroups.filter((x) => x !== g.id) })} />
                        {g.name}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </Choice>
          )}
          <Choice chosen={resource.kind === 'all'} onChoose={() => setResource({ kind: 'all' })} title={allLabel}
            hint={list.listings.length ? COPY.count(list.listings.length) : W.none} badge={admin ? W.onlyAdmins : undefined} />
        </div>
      )}

      {error && <p role="alert" className="mt-4 font-sans text-[15px] text-error-strong">{error}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-sans text-[13px] text-ink-secondary">{W.footer}</p>
        <div className="flex items-center gap-2">
          <button type="button" className={BTN_QUIET} onClick={() => navigate(back)} disabled={busy}>{P.cancel}</button>
          {busy || !resourceReady(resource) || !list
            ? <button type="button" className={BTN_OFF} disabled aria-disabled="true">{busy ? P.saving : P.save}</button>
            : <button type="button" className={BTN_MAIN} onClick={() => void save()}>{P.save}</button>}
        </div>
      </div>
    </AjustesShell>
  )
}
