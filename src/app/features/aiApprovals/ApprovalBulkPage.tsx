// IA-30b — several changes asked together, approved with ONE yes: all or none (concept w-ia-ap-bulk, w-ia-ap-stale). The page lists
// each change as Hoy → Después; APROBAR LOS N CAMBIOS sends ONE command and the server applies every one or none (it takes back the ones
// it had applied if a later one fails). The page shows only what the server confirmed: it re-reads after every answer.
import { useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { TriangleAlert, Tag } from 'lucide-react'
import { BackLink, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import AiTabs, { APPROVALS_PATH } from '@/app/features/aiConnections/AiTabs'
import { BTN_MAIN, BTN_OFF, BTN_OUTLINE, CARD } from '@/app/features/aiConnections/ConnectionsParts'
import { useListingNames } from '@/app/features/activity/hooks/useMyActivity'
import { BULK, DETAIL as W } from './aiApprovalsWords'
import { atTime, bulkable, canDecide, dayTime, manyHeading, MANY_MAX, permissionLine, plain, providerOfApproval, stateOf, type Approval } from './approvalsModel'
import { AskedByCard } from './ApprovalParts'
import { approveMany, decideApproval } from './approvalsService'
import { useApprovals, useCompanyInmId, useConnectionFacts } from './useApprovals'
import { useQueryClient } from '@tanstack/react-query'

export const bulkPath = (ids: string[]) => `${APPROVALS_PATH}/juntos?ids=${ids.join(',')}`

/** The ids in the address, each a plain id, between two and the server's ceiling, none twice; else null. */
export function idsFromAddress(raw: string | null): string[] | null {
  if (!raw) return null
  const ids = raw.split(',').map((i) => plain(i))
  if (ids.some((i) => i === null) || ids.length < 2 || ids.length > MANY_MAX || new Set(ids).size !== ids.length) return null
  return ids as string[]
}

export default function ApprovalBulkPage() {
  return <ToastProvider><Bulk /></ToastProvider>
}

const short = (t: string) => (t.length > 90 ? `${t.slice(0, 87)}…` : t)

function Bulk() {
  const [params] = useSearchParams()
  const ids = idsFromAddress(params.get('ids'))
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ready } = useAccountContext()
  const inmId = useCompanyInmId()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const uid = aiOn === true && firebaseUser ? firebaseUser.uid : null
  const list = useApprovals(uid, aiOn === true, inmId)
  const { facts, ready: factsReady } = useConnectionFacts(uid)
  const found = (list.data ?? []).filter((a) => ids?.includes(a.id))
  const names = useListingNames(found.map((a) => ({ target: a.listingId ? { kind: 'listing', id: a.listingId } : null })))
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // One key per request until the server answers it: a retry after a lost answer is the same request.
  const key = useRef<string | null>(null)
  const inFlight = useRef(false)

  if (aiOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || !isInitialized || !ready) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  const shell = (children: React.ReactNode) => <AjustesShell activeTo={AI_CONNECTIONS_PATH}><AiTabs active="approvals" />{children}</AjustesShell>
  const back = <BackLink to={APPROVALS_PATH}>{W.back}</BackLink>
  if (list.isLoading || (!factsReady && !list.error)) return shell(<div className="mt-8 flex justify-center"><Spinner size="lg" /></div>)
  const items = ids ? ids.map((id) => found.find((a) => a.id === id)).filter((a): a is Approval => !!a) : []
  const accountKeys = new Set(items.map((a) => a.accountKey))
  if (list.error || !ids || items.length !== ids.length || accountKeys.size !== 1 || !items[0]!.accountKey || !items.every(bulkable)) {
    return shell(<><div className="mt-4">{back}</div><p role="alert" className="mt-4 font-sans text-[15px] text-ink">{list.error ? W.loadFailed : BULK.missing}</p></>)
  }

  const now = Date.now()
  const accountKey = items[0]!.accountKey!
  const ai = providerOfApproval(items[0]!, facts)
  const states = items.map((a) => stateOf(a, facts, now))
  const live = states.every((s) => canDecide(s))
  const changed = states.includes('changed')
  const first = items[0]!
  const label = (a: Approval) => (a.listingId ? names[a.listingId]?.label ?? '' : '') || 'Publicación'
  const n = items.length
  const changedItem = items.find((_, i) => states[i] === 'changed')
  const changedLabel = changedItem ? label(changedItem) : ''
  const changedName = changedLabel && changedLabel !== 'Publicación' && changedLabel !== 'Cargando…' ? changedLabel : null

  async function approve() {
    if (!uid || inFlight.current) return
    inFlight.current = true
    setBusy('approve'); setError(null)
    const k = (key.current ??= crypto.randomUUID().replace(/-/g, '') + 'ab')
    const r = await approveMany(uid, ids!, k, accountKey)
    inFlight.current = false
    setBusy(null)
    if (r.ok || r.code !== 'error') key.current = null
    if (!r.ok) setError(r.message || BULK.approveFailed)
    await qc.invalidateQueries({ queryKey: ['aiApprovals'] })
    // The toast says what the re-read confirms, never what was only sent.
    if (r.ok) {
      const fresh = qc.getQueryData<Approval[]>(['aiApprovals', 'list', uid, inmId]) ?? []
      if (ids!.every((id) => fresh.find((a) => a.id === id)?.status === 'approved')) toast.show({ kind: 'done', message: BULK.done(n) })
      navigate(APPROVALS_PATH)
    }
  }

  async function rejectAll() {
    if (!uid || inFlight.current) return
    inFlight.current = true
    setBusy('reject'); setError(null)
    let failed = false
    for (const id of ids!) {
      const r = await decideApproval(uid, id, 'reject', crypto.randomUUID().replace(/-/g, '') + 'ab', accountKey)
      if (!r.ok) { failed = true; setError(r.message || BULK.rejectFailed); break }
    }
    inFlight.current = false
    setBusy(null)
    await qc.invalidateQueries({ queryKey: ['aiApprovals'] })
    if (!failed) { toast.show({ kind: 'done', message: BULK.rejected }); navigate(APPROVALS_PATH) }
  }

  return shell(
    <>
      <div className="mt-5">{back}</div>
      <h2 className="mt-1 font-serif text-[26px] font-normal leading-[32px] text-ink md:text-[32px] md:leading-[38px]">{manyHeading(items, ai)}</h2>
      <p className="mt-1 font-sans text-[15px] text-ink-secondary">Pedido {atTime(first.createdAtMs, now)}{live ? ` · Vence ${atTime(Math.min(...items.map((a) => a.expiresAtMs ?? Infinity)), now)}` : ''}</p>

      {changed && (
        <div role="status" className="mt-4 flex items-start gap-3 rounded-2xl bg-yellow-soft px-4 py-3">
          <TriangleAlert className="mt-0.5 h-5 w-5 flex-none text-ink" aria-hidden="true" />
          <div className="min-w-0 font-sans text-[14px] leading-[20px] text-ink"><p className="font-medium">{changedName ? BULK.staleNamed(changedName) : BULK.staleTitle}</p><p>{BULK.staleLine}</p></div>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className={`${CARD} flex items-center gap-3 px-4 py-3 sm:px-5`}>
            <Tag className="h-5 w-5 flex-none text-secondary" aria-hidden="true" />
            <p className="font-sans text-[15px] text-ink">{BULK.allOrNone}</p>
          </div>
          <section className={`${CARD} px-4 py-2 sm:px-5`} aria-label={W.changeLabel}>
            {/* On a phone each change is a name with Hoy and Después under it; from 640 px a table. */}
            <div className="hidden grid-cols-[34%_33%_33%] gap-x-2 py-3 font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary sm:grid" aria-hidden="true">
              <span>{BULK.property}</span><span>{BULK.today}</span><span>{BULK.after}</span>
            </div>
            <ul>
              {items.map((a, i) => {
                const c = a.changes[0]
                // A price stays on one line; words wrap.
                const wrap = a.kind === 'price' ? 'whitespace-nowrap' : 'break-words'
                return (
                  <li key={a.id} className={`grid grid-cols-2 gap-x-2 gap-y-1 border-t border-border py-3 font-sans text-[15px] first:border-t-0 sm:grid-cols-[34%_33%_33%] sm:first:border-t ${states[i] === 'changed' ? 'bg-yellow-soft' : ''}`}>
                    <p className="col-span-2 break-words font-medium text-ink sm:col-span-1">{label(a)}</p>
                    <div className="min-w-0"><span className="text-xs font-medium uppercase tracking-wide text-ink-secondary sm:hidden">{BULK.today}</span><p className={`${wrap} text-ink`}>{c && !c.hidden ? short(c.before) : '—'}</p></div>
                    <div className="min-w-0"><span className="text-xs font-medium uppercase tracking-wide text-ink-secondary sm:hidden">{BULK.after}</span><p className={`${wrap} font-medium text-green-d`}>{c && !c.hidden ? short(c.after) : '—'}</p></div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <AskedByCard ai={ai} rows={[[W.permission, permissionLine], [W.asked, dayTime(first.createdAtMs, now)], [W.expires, dayTime(Math.min(...items.map((a) => a.expiresAtMs ?? Infinity)), now)]]} />
          <section className={`${CARD} px-4 py-4 sm:px-5`} aria-label="Decidir">
            <div className="flex flex-col gap-3">
              {live
                ? <button type="button" className={BTN_MAIN} disabled={busy !== null} onClick={() => void approve()}>{busy === 'approve' ? BULK.doing : BULK.approve(n)}</button>
                : <button type="button" disabled className={BTN_OFF}>{BULK.approve(n)}</button>}
              <button type="button" className={BTN_OUTLINE} disabled={busy !== null} onClick={() => void rejectAll()}>{busy === 'reject' ? BULK.rejecting : BULK.reject}</button>
              <p className="font-sans text-[14px] leading-[20px] text-ink">{live ? BULK.note : BULK.cannot}</p>
              {error && <p role="alert" className="font-sans text-[15px] text-error-strong">{error}</p>}
            </div>
          </section>
        </aside>
      </div>
    </>,
  )
}
