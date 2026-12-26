// IA-30 — Ajustes → Conexiones de IA → Aprobaciones (concept w-ia-ap-list, b-ia-ap-states): what an AI may only PROPOSE waits here,
// with the count on the tab; before it, the last ones decided. Behind `aiConnections`; the rows come from `approvals`.
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Clock, Hand, Pause, Ban, TriangleAlert, Check, X, Upload, FileText, Tag, Trash2, Repeat, Video } from 'lucide-react'
import { Button, Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import AiTabs, { APPROVALS_PATH } from '@/app/features/aiConnections/AiTabs'
import { BTN_MAIN, CARD } from '@/app/features/aiConnections/ConnectionsParts'
import { useListingNames } from '@/app/features/activity/hooks/useMyActivity'
import { BULK, LIST } from './aiApprovalsWords'
import {
  canDecide, dayTime, groupApprovals, providerOfApproval, stateLine, stateOf, titleOf, whyWaits, type Approval, type ApprovalKind, type ApprovalState, type ApprovalGroup, type ConnectionFacts,
} from './approvalsModel'
import { ApprovalChip } from './ApprovalParts'
import { bulkPath } from './ApprovalBulkPage'
import { useApprovals, useCompanyInmId, useConnectionFacts } from './useApprovals'
import { useSpendWaiting } from '@/app/features/studioVideo/spend/useSpend'
import { ROW as SPEND_ROW, SPEND_PATH } from '@/app/features/studioVideo/spend/spendWords'
import type { SpendView } from '@/app/features/studioVideo/studioVideoApi'

export const approvalPath = (id: string) => `${APPROVALS_PATH}/${id}`

const KIND_ICON: Record<ApprovalKind, typeof Upload> = { publish: Upload, price: Tag, description: FileText, delete: Trash2, status: Repeat, availability: Repeat, other: FileText }
const STATE_ICON: Partial<Record<ApprovalState, typeof Upload>> = { approved: Check, rejected: X, expired: Clock, changed: TriangleAlert, paused: Pause, revoked: Ban }

export default function ApprovalsPage() {
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ready } = useAccountContext()
  const location = useLocation()
  const uid = aiOn === true && firebaseUser ? firebaseUser.uid : null
  const inmId = useCompanyInmId()
  const approvals = useApprovals(uid, aiOn === true, inmId)
  // STU-SPEND-APPROVAL: an asesor's request to create a video with the company's credits waits here too (administrators only).
  const spend = useSpendWaiting()
  const { facts, ready: factsReady } = useConnectionFacts(uid)
  const names = useListingNames((approvals.data ?? []).map((a) => ({ target: a.listingId ? { kind: 'listing', id: a.listingId } : null })))

  if (aiOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || !isInitialized || !ready) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  const now = Date.now()
  const all = approvals.data ?? []
  const waiting = all.filter((a) => a.status === 'pending')
  const decided = all.filter((a) => a.status !== 'pending' && a.status !== 'failed')
  // A waiting request that already ran out of time or lost its connection is not «waiting for you» any more: it goes to «Antes».
  const live = waiting.filter((a) => canDecide(stateOf(a, facts, now)))
  const past = [...waiting.filter((a) => !canDecide(stateOf(a, facts, now))), ...decided].sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0))
  const spendRows = spend.rows
  const waitingCount = live.length + spendRows.length
  const code = (approvals.error as { code?: string } | null)?.code
  const { groups, single } = groupApprovals(live, facts, now)
  // Waiting rows newest first: a group stands where its newest change would.
  const rows = [...single.map((a) => ({ at: a.createdAtMs ?? 0, a, g: null as ApprovalGroup | null })), ...groups.map((g) => ({ at: Math.max(...g.items.map((x) => x.createdAtMs ?? 0)), a: null as Approval | null, g }))].sort((x, y) => y.at - x.at)
  const label = (a: Approval) => (a.listingId ? names[a.listingId]?.label ?? '' : '')

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <AiTabs active="approvals" />
      {approvals.isLoading || (!factsReady && all.length > 0) ? <div className="mt-8 flex justify-center"><Spinner size="lg" /></div>
        : approvals.error ? (
          <div role="alert" className={`${CARD} mt-4 px-5 py-5`}>
            <p className="font-sans text-[15px] text-ink">{code === 'permission-denied' || code === 'failed-precondition' ? LIST.notYet : LIST.loadFailed}</p>
            {code !== 'permission-denied' && code !== 'failed-precondition' && <div className="mt-3"><Button type="button" variant="outline" size="sm" onClick={() => void approvals.refetch()}>{LIST.retry}</Button></div>}
          </div>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{waitingCount === 1 ? LIST.waitingOne : LIST.waiting(waitingCount)}</h3>
              <p className="font-sans text-[14px] text-ink-secondary">{LIST.hint}</p>
            </div>
            {waitingCount === 0 ? (
              <div className={`${CARD} mt-2 px-5 py-6`}>
                <p className="font-sans text-[16px] font-medium text-ink">{LIST.empty}</p>
                <p className="mt-1 font-sans text-[14px] text-ink-secondary">{LIST.emptyHelp}</p>
              </div>
            ) : (
              <ul className="mt-2 flex flex-col gap-3">
                {spendRows.map((r) => <SpendRow key={r.quoteId} r={r} now={now} inm={spend.access.status === 'on' ? spend.access.company?.inmName ?? null : null} />)}
                {rows.map((r) => (r.g ? <GroupRow key={r.g.key} g={r.g} facts={facts} now={now} /> : <WaitingRow key={r.a!.id} a={r.a!} facts={facts} now={now} label={label(r.a!)} />))}
              </ul>
            )}
            {past.length > 0 && (
              <>
                <h3 className="mt-7 font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{LIST.before}</h3>
                <ul className={`${CARD} mt-2 px-4`}>
                  {past.map((a) => <PastRow key={a.id} a={a} facts={facts} now={now} label={label(a)} />)}
                </ul>
              </>
            )}
          </>
        )}
    </AjustesShell>
  )
}

/** STU-SPEND-APPROVAL: a member's request to create a video; the same card as the others, REVISAR opens the drawn detail. */
function SpendRow({ r, now, inm }: { r: SpendView; now: number; inm: string | null }) {
  return (
    <li className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5`}>
      <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-green-soft text-secondary" aria-hidden="true"><Video className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-sans text-[17px] font-medium leading-[24px] text-ink">{SPEND_ROW.title(r.requestedBy.name)}</p>
        <p className="mt-0.5 flex items-start gap-1.5 font-sans text-[14px] leading-[20px] text-ink"><Hand className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /><span><strong className="font-medium">{LIST.waitsForYou}</strong> con los créditos de tu inmobiliaria</span></p>
        <p className="mt-1 font-sans text-[14px] text-ink-secondary">{SPEND_ROW.account(inm)} · pedido {dayTime(r.createdAt, now).replace(/^hoy /, '')}</p>
      </div>
      <div className="flex w-full flex-none flex-row items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
        <p className="font-sans text-[14px] text-ink">{LIST.expires(dayTime(r.expiresAt, now))}</p>
        <Link to={SPEND_PATH(r.quoteId)} className={BTN_MAIN}>{LIST.review}</Link>
      </div>
    </li>
  )
}

function WaitingRow({ a, facts, now, label }: { a: Approval; facts: ConnectionFacts; now: number; label: string }) {
  const Icon = KIND_ICON[a.kind]
  return (
    <li className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5`}>
      <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-green-soft text-secondary" aria-hidden="true"><Icon className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-sans text-[17px] font-medium leading-[24px] text-ink">{titleOf(a, label)}</p>
        <p className="mt-0.5 flex items-start gap-1.5 font-sans text-[14px] leading-[20px] text-ink"><Hand className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /><span><strong className="font-medium">{LIST.waitsForYou}</strong> {whyWaits(a)}</span></p>
        <p className="mt-1 font-sans text-[14px] text-ink-secondary">{providerOfApproval(a, facts)} · pedido {dayTime(a.createdAtMs, now).replace(/^hoy /, '')}</p>
      </div>
      <div className="flex w-full flex-none flex-row items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
        <p className="font-sans text-[14px] text-ink">{LIST.expires(dayTime(a.expiresAtMs, now))}</p>
        <Link to={approvalPath(a.id)} className={BTN_MAIN}>{LIST.review}</Link>
      </div>
    </li>
  )
}

/** Several changes asked together: ONE row, one yes for all (w-ia-ap-bulk). */
function GroupRow({ g, facts, now }: { g: ApprovalGroup; facts: ConnectionFacts; now: number }) {
  const n = g.items.length
  const kind = g.items.every((a) => a.kind === 'price') ? 'price' : g.items.every((a) => a.kind === 'description') ? 'description' : 'mixed'
  const first = g.items[0]!
  const soonest = Math.min(...g.items.map((a) => a.expiresAtMs ?? Infinity))
  return (
    <li className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5`}>
      <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-green-soft text-secondary" aria-hidden="true"><Tag className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-sans text-[17px] font-medium leading-[24px] text-ink">{BULK.rowTitle(n, kind)}</p>
        <p className="mt-0.5 flex items-start gap-1.5 font-sans text-[14px] leading-[20px] text-ink"><Hand className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /><span><strong className="font-medium">{LIST.waitsForYou}</strong> {BULK.rowWhy}</span></p>
        <p className="mt-1 font-sans text-[14px] text-ink-secondary">{providerOfApproval(first, facts)} · pedido {dayTime(first.createdAtMs, now).replace(/^hoy /, '')}</p>
      </div>
      <div className="flex w-full flex-none flex-row items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
        <p className="font-sans text-[14px] text-ink">{LIST.expires(dayTime(soonest, now))}</p>
        <Link to={bulkPath(g.items.map((a) => a.id))} className={BTN_MAIN}>{LIST.review}</Link>
      </div>
    </li>
  )
}

function PastRow({ a, facts, now, label }: { a: Approval; facts: ConnectionFacts; now: number; label: string }) {
  const state = stateOf(a, facts, now)
  const Icon = STATE_ICON[state] ?? KIND_ICON[a.kind]
  const ai = providerOfApproval(a, facts)
  return (
    <li className="border-b border-border last:border-b-0">
      <Link to={approvalPath(a.id)} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-surface-muted text-ink-secondary" aria-hidden="true"><Icon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1 basis-52">
          <span className="block font-sans text-[16px] font-medium text-ink">{titleOf(a, label)}</span>
          <span className="block font-sans text-[14px] text-ink-secondary">{stateLine(a, state, ai, now)}</span>
        </span>
        <ApprovalChip state={state} />
      </Link>
    </li>
  )
}
