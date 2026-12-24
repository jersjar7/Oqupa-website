// IA-30 — one approval (concept w-ia-ap-publish, w-ia-ap-stale, w-ia-ap-expired, w-ia-ap-done, b-ia-ap-states). She sees EXACTLY what
// she would be approving; APROBAR applies that and nothing else (the server re-checks the version and the expiry), and a change made by
// hand after the request makes it «Cambió» and unapprovable. The page shows only what the server confirmed: it re-reads after every answer.
import { useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Ban, Check, Clock, Pause, TriangleAlert } from 'lucide-react'
import { BackLink, ConfirmDialog, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import AiTabs, { APPROVALS_PATH } from '@/app/features/aiConnections/AiTabs'
import { BTN_MAIN, BTN_OUTLINE, CARD, BTN_OFF } from '@/app/features/aiConnections/ConnectionsParts'
import { newIdempotencyKey, undoActivityEvent } from '@/app/features/activity/services/undoService'
import { DETAIL as W } from './aiApprovalsWords'
import { atTime, canDecide, dayTime, headingOf, permissionLine, providerOfApproval, stateBanner, stateOf, whyWaits, type Approval } from './approvalsModel'
import { AskedByCard, ListingPreview } from './ApprovalParts'
import { decideApproval } from './approvalsService'
import { useApproval, useConnectionFacts } from './useApprovals'
import { useListingFacts } from './listingFacts'
import { useQueryClient } from '@tanstack/react-query'

const lowerFirst = (t: string) => (t ? t[0]!.toLowerCase() + t.slice(1) : t)
const BANNER_TONE = { yellow: 'bg-yellow-soft', grey: 'bg-surface-muted', green: 'bg-green-soft', red: 'bg-red-soft' } as const
const BANNER_ICON = { changed: TriangleAlert, expired: Clock, rejected: Ban, paused: Pause, revoked: Ban, failed: Ban, approved: Check, pending: Check } as const

export default function ApprovalDetailPage() {
  return <ToastProvider><Detail /></ToastProvider>
}

function Detail() {
  const { id = '' } = useParams()
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ready } = useAccountContext()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const uid = aiOn === true && firebaseUser ? firebaseUser.uid : null
  const one = useApproval(uid, id, aiOn === true)
  const { facts, ready: factsReady } = useConnectionFacts(uid)
  const a = one.data ?? null
  const listing = useListingFacts(a?.listingId)
  const [busy, setBusy] = useState<'approve' | 'reject' | 'undo' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [undoing, setUndoing] = useState(false)
  // One key per decision until it is answered by the server: a retry after a lost answer is the same request.
  const keys = useRef<{ approve?: string; reject?: string; undo?: string }>({})
  const inFlight = useRef(false)

  if (aiOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || !isInitialized || !ready) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  const back = <BackLink to={APPROVALS_PATH}>{W.back}</BackLink>
  if (one.isLoading || (a && !factsReady)) return <AjustesShell activeTo={AI_CONNECTIONS_PATH}><AiTabs active="approvals" /><div className="mt-8 flex justify-center"><Spinner size="lg" /></div></AjustesShell>
  if (one.error || !a) {
    return (
      <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
        <AiTabs active="approvals" />
        <div className="mt-4">{back}</div>
        <p role="alert" className="mt-4 font-sans text-[15px] text-ink">{one.error ? W.loadFailed : W.notFound}</p>
      </AjustesShell>
    )
  }

  const now = Date.now()
  const state = stateOf(a, facts, now)
  const ai = providerOfApproval(a, facts)
  const banner = stateBanner(state)
  const live = canDecide(state)
  // «Publicada» only while the listing really is on the air: after Deshacer it is not, and the page says so (it never keeps a state the server no longer has).
  const onAir = !listing.data || listing.data.status === 'active'
  const isPublishDone = state === 'approved' && a.kind === 'publish' && onAir
  const publishUndone = state === 'approved' && a.kind === 'publish' && !onAir
  // A request kind this page cannot show in full (a visit, an owner report…) is never approved blind: she can only reject it here.
  const showable = a.kind !== 'other' || a.changes.length > 0
  const reasonGone = state === 'changed' && a.staleReason === 'deleted'

  async function decide(kind: 'approve' | 'reject') {
    if (!uid || inFlight.current) return
    inFlight.current = true
    setBusy(kind); setError(null)
    const key = (keys.current[kind] ??= newIdempotencyKey())
    // A change on a company listing acts on the company's account, not the person's own.
    const r = a!.accountKey && a!.accountKey !== uid ? await decideApproval(uid, id, kind, key, a!.accountKey) : await decideApproval(uid, id, kind, key)
    inFlight.current = false
    setBusy(null)
    // An answer from the server (even a refusal) ends this request; the next try is a new one.
    if (r.ok || r.code !== 'error') delete keys.current[kind]
    if (!r.ok) setError(r.message || (kind === 'approve' ? W.approveFailed : W.rejectFailed))
    await qc.invalidateQueries({ queryKey: ['aiApprovals'] })
    // The toast says what the re-read confirms, never what was only sent.
    const fresh = qc.getQueryData<Approval | null>(['aiApprovals', 'one', uid, id])
    if (r.ok && kind === 'approve' && fresh?.status === 'approved') toast.show({ kind: 'done', message: a!.kind === 'publish' ? 'Publicada.' : 'Aprobado.' })
    if (r.ok && kind === 'reject') toast.show({ kind: 'done', message: 'Rechazada.' })
    if (r.ok && kind === 'reject') navigate(APPROVALS_PATH)
  }

  async function undo() {
    if (!uid || !a?.resultEventId || inFlight.current) return
    inFlight.current = true
    setBusy('undo'); setError(null)
    const key = (keys.current.undo ??= newIdempotencyKey())
    const r = await undoActivityEvent({ eventId: a.resultEventId, uid, idempotencyKey: key })
    inFlight.current = false
    setBusy(null)
    if (r.ok || r.code !== 'error') delete keys.current.undo
    if (!r.ok) { setError(r.message || W.undoFailed); return }
    setUndoing(false)
    toast.show({ kind: 'done', message: W.undoDone })
    await qc.invalidateQueries({ queryKey: ['aiApprovals'] })
    await qc.invalidateQueries({ queryKey: ['aiListingFacts'] })
  }

  const askedRows: Array<[string, React.ReactNode]> = [[W.permission, permissionLine]]
  if (live) askedRows.push([W.why, whyWaits(a)])
  askedRows.push([W.asked, dayTime(a.createdAtMs, now)])
  askedRows.push(state === 'approved' ? [W.approved, dayTime(a.decidedAtMs, now)] : state === 'rejected' ? [W.rejected, dayTime(a.decidedAtMs, now)] : state === 'expired' ? [W.expired, dayTime(a.expiresAtMs, now)] : [W.expires, dayTime(a.expiresAtMs, now)])

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <AiTabs active="approvals" />
      <div className="mt-5">{back}</div>
      <h2 className="mt-1 font-serif text-[26px] font-normal leading-[32px] text-ink md:text-[32px] md:leading-[38px]">{headingOf(a, state, ai)}</h2>
      <p className="mt-1 font-sans text-[15px] text-ink-secondary">
        {state === 'approved' ? `Aprobaste ${atTime(a.decidedAtMs, now)}` : `Pedido ${atTime(a.createdAtMs, now)}${state === 'expired' ? ` · Venció ${atTime(a.expiresAtMs, now)}` : live ? ` · Vence ${atTime(a.expiresAtMs, now)}` : ''}`}
      </p>

      {publishUndone && <Banner tone="grey" Icon={Check} title={W.undoneTitle} line={W.undoneLine} />}
      {isPublishDone && <Banner tone="green" Icon={Check} title="Publicada" line={`${listing.data ? `La ${lowerFirst(listing.data.label)}` : 'La casa'} ya está en el mapa, con tu nombre.`} />}
      {banner && <Banner tone={banner.tone} Icon={BANNER_ICON[state]} title={banner.title} line={reasonGone ? W.staleGone : banner.line} />}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {a.kind === 'publish' || a.kind === 'delete' || a.kind === 'status' || a.kind === 'availability' ? (
            listing.data
              ? <ListingPreview facts={listing.data} listingId={a.listingId} heading={W.looksLike} dim={state === 'expired'} />
              : <div className={`${CARD} px-5 py-5`}>{listing.isLoading ? <Spinner size="md" /> : <p className="font-sans text-[15px] text-ink-secondary">La publicación ya no está.</p>}</div>
          ) : null}
          {a.kind === 'publish' && listing.data?.description && (
            <section className={`${CARD} px-4 py-4 sm:px-5`} aria-labelledby="desc-h">
              <h3 id="desc-h" className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{W.description}</h3>
              <p className="mt-2 whitespace-pre-line font-sans text-[16px] leading-[24px] text-ink">{listing.data.description}</p>
            </section>
          )}
          {(a.kind === 'description' || a.kind === 'price' || a.kind === 'status' || a.kind === 'availability' || a.kind === 'other') && a.changes.length > 0 && <ChangeCard a={a} label={listing.data?.label ?? 'Publicación'} />}
          {a.kind === 'delete' && <p className={`${CARD} px-5 py-4 font-sans text-[15px] text-ink`}>{W.deleteNote}</p>}
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <AskedByCard ai={ai} rows={askedRows} />
          <section className={`${CARD} px-4 py-4 sm:px-5`} aria-label="Decidir">
            {live && (
              <div className="flex flex-col gap-3">
                {showable
                  ? <button type="button" className={BTN_MAIN} disabled={busy !== null} onClick={() => void decide('approve')}>{busy === 'approve' ? W.doing : a.kind === 'publish' ? W.approvePublish : W.approve}</button>
                  : <><button type="button" disabled className={BTN_OFF}>{W.approve}</button><p className="font-sans text-[14px] leading-[20px] text-ink">{W.notHere}</p></>}
                <button type="button" className={BTN_OUTLINE} disabled={busy !== null} onClick={() => void decide('reject')}>{busy === 'reject' ? W.rejecting : W.reject}</button>
                {showable && <p className="font-sans text-[14px] leading-[20px] text-ink">{a.kind === 'publish' ? W.publishNote : W.changeNote}</p>}
              </div>
            )}
            {!live && state === 'changed' && (
              <div className="flex flex-col gap-3"><button type="button" disabled className={BTN_OFF}>{a.kind === 'publish' ? W.approvePublish : W.approve}</button><button type="button" className={BTN_OUTLINE} disabled={busy !== null} onClick={() => void decide('reject')}>{W.reject}</button></div>
            )}
            {isPublishDone && (
              <div className="flex flex-col gap-3">
                {a.listingId && <a href={`/property/${a.listingId}`} className={BTN_MAIN}>{W.seePublication}</a>}
                <button type="button" className={BTN_OUTLINE} disabled={!a.resultEventId} onClick={() => { setError(null); setUndoing(true) }}>{W.undo}</button>
                <p className="font-sans text-[14px] text-ink-secondary">{W.undoNote}</p>
              </div>
            )}
            {!live && state !== 'changed' && !isPublishDone && (
              <div className="flex flex-col gap-3">
                <button type="button" className={BTN_OUTLINE} onClick={() => navigate(APPROVALS_PATH)}>{W.close}</button>
                {state === 'expired' && <p className="font-sans text-[14px] text-ink-secondary">{W.expiredNote}</p>}
              </div>
            )}
            {error && !undoing && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{error}</p>}
          </section>
        </aside>
      </div>

      <ConfirmDialog open={undoing} title={W.undoTitle} body={W.undoNote} confirmLabel={W.undo} tone="main" saving={busy === 'undo'} error={error} onConfirm={() => void undo()} onCancel={() => setUndoing(false)} />
    </AjustesShell>
  )
}

function Banner({ tone, Icon, title, line }: { tone: keyof typeof BANNER_TONE; Icon: typeof Check; title: string; line: string }) {
  return (
    <div role="status" className={`mt-4 flex items-start gap-3 rounded-2xl px-4 py-3 ${BANNER_TONE[tone]}`}>
      <Icon className="mt-0.5 h-5 w-5 flex-none text-ink" aria-hidden="true" />
      <div className="min-w-0 font-sans text-[14px] leading-[20px] text-ink"><p className="font-medium">{title}</p><p>{line}</p></div>
    </div>
  )
}

/** Hoy → Después for what an AI would change (a price, a status), or Antes → Ahora for words. */
function ChangeCard({ a, label }: { a: Approval; label: string }) {
  return (
    <section className={`${CARD} px-4 py-4 sm:px-5`} aria-label={W.changeLabel}>
      <ul className="flex flex-col gap-4">
        {a.changes.map((c) => (
          <li key={c.field}>
            <p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{c.label} · {label}</p>
            {c.hidden ? <p className="mt-2 font-sans text-[15px] text-ink">{c.hiddenNote}</p> : (
              <div className="mt-2 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
                <div className="rounded-2xl bg-surface-muted px-4 py-3"><p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{c.field === 'description' ? W.before : W.today}</p><p className="mt-1 whitespace-pre-line font-sans text-[16px] leading-[24px] text-ink">{c.before}</p></div>
                <span aria-hidden="true" className="self-center text-center font-sans text-xl text-ink">→</span>
                <div className="rounded-2xl bg-green-soft px-4 py-3"><p className="font-sans text-xs font-medium uppercase tracking-wide text-green-d">{c.field === 'description' ? W.now : W.then}</p><p className="mt-1 whitespace-pre-line font-sans text-[16px] font-medium leading-[24px] text-green-d">{c.after}</p></div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
