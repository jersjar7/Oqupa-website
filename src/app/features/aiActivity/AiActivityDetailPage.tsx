// IA-32 — one row of Actividad de tu IA (concept w-ia-act-detail, w-ia-act-undo, w-ia-act-undone, w-ia-act-undo-blocked, w-ia-act-denied):
// before and after, who and how, and DESHACER with its confirm. A change someone made by hand afterwards is refused by the server;
// the page then says so in the drawn «Ya no se puede deshacer» and keeps the button off. A refusal discloses nothing about other listings.
import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Ban, Check, Clock, ShieldCheck, TriangleAlert, Undo2 } from 'lucide-react'
import { BackLink, ConfirmDialog, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import AiTabs, { AI_ACTIVITY_PATH } from '@/app/features/aiConnections/AiTabs'
import { BTN_MAIN, BTN_OFF, BTN_OUTLINE, CARD } from '@/app/features/aiConnections/ConnectionsParts'
import { ACTIVITY_SWITCH } from '@/app/features/activity/activitySwitch'
import { useMyActivity } from '@/app/features/activity/hooks/useMyActivity'
import { newIdempotencyKey, undoActivityEvent } from '@/app/features/activity/services/undoService'
import { atTime, clock, providerOfApproval } from '@/app/features/aiApprovals/approvalsModel'
import { Facts } from '@/app/features/aiApprovals/ApprovalParts'
import { useApprovals, useConnectionFacts } from '@/app/features/aiApprovals/useApprovals'
import { useListingFacts } from '@/app/features/aiApprovals/listingFacts'
import { approvalPath } from '@/app/features/aiApprovals/ApprovalsPage'
import { buildFeed, canUndoAi, fieldChanges, titleOf, undoOfRow, undoWords } from './aiActivityModel'
import { ACT as W } from './aiActivityWords'

export default function AiActivityDetailPage() {
  return <ToastProvider><Detail /></ToastProvider>
}

function Detail() {
  const { id = '' } = useParams()
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const actOn = useCapabilitySwitchState(ACTIVITY_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ready } = useAccountContext()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const uid = aiOn === true && actOn === true && firebaseUser ? firebaseUser.uid : null
  const rows = useMyActivity(uid, true)
  const approvals = useApprovals(uid, true)
  const { facts } = useConnectionFacts(uid)
  const item = rows.data ? buildFeed(rows.data, approvals.data ?? [], (a) => providerOfApproval(a, facts)).find((i) => i.id === id) ?? null : null
  const listing = useListingFacts(item?.listingId)
  const [asking, setAsking] = useState(!!(location.state as { confirm?: boolean } | null)?.confirm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState<string | null>(null)
  const key = useRef<string | null>(null)
  const inFlight = useRef(false)

  if (aiOn === false || actOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || actOn === 'loading' || !isInitialized || !ready) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  const back = <BackLink to={AI_ACTIVITY_PATH}>{W.back}</BackLink>
  if (rows.isLoading) return <AjustesShell activeTo={AI_CONNECTIONS_PATH}><AiTabs active="activity" /><div className="mt-8 flex justify-center"><Spinner size="lg" /></div></AjustesShell>
  if (!item) return <AjustesShell activeTo={AI_CONNECTIONS_PATH}><AiTabs active="activity" /><div className="mt-4">{back}</div><p role="alert" className="mt-4 font-sans text-[15px] text-ink">{rows.error ? 'No pudimos cargar esta actividad.' : W.notFound}</p></AjustesShell>

  const e = item.event
  const now = Date.now()
  const undoRow = rows.data ? undoOfRow(rows.data, e.id) : null
  const canUndo = canUndoAi(e, uid) && !blocked
  const when = `${atTime(e.at?.getTime() ?? null, now).replace(/^(\w)/, (m) => m.toUpperCase())}`
  const changes = fieldChanges(e)
  const textual = changes.length === 1 && changes[0]!.field === 'description'
  const refused = item.outcome === 'refused' || item.outcome === 'unavailable'
  const approval = item.viaApproval

  async function undo() {
    if (!uid || inFlight.current) return
    inFlight.current = true
    setBusy(true); setError(null)
    key.current ??= newIdempotencyKey()
    const r = await undoActivityEvent({ eventId: e.id, uid, idempotencyKey: key.current })
    inFlight.current = false
    setBusy(false)
    if (r.ok || r.code !== 'error') key.current = null
    await qc.invalidateQueries({ queryKey: ['activity'] })
    if (r.ok) { setAsking(false); toast.show({ kind: 'done', message: W.undoDone }); return }
    if (r.code === 'stale') { setAsking(false); setBlocked(r.message); return }
    setError(r.message || W.undoFailed)
  }

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <AiTabs active="activity" />
      <div className="mt-5">{back}</div>
      <h2 className="mt-1 font-serif text-[26px] font-normal leading-[32px] text-ink md:text-[32px] md:leading-[38px]">{titleOf(item)}</h2>
      <p className="mt-1 font-sans text-[15px] text-ink-secondary">{when}</p>

      {item.outcome === 'undone' && <Banner tone="green" Icon={Check} title={W.restoredTitle} line={W.restoredLine(undoRow?.at ? `a las ${clock(undoRow.at.getTime())}` : 'antes')} />}
      {blocked && <Banner tone="yellow" Icon={TriangleAlert} title={W.blockedTitle} line={blocked || W.blockedLine} />}
      {item.outcome === 'unavailable' && <Banner tone="grey" Icon={Ban} title={W.unavailableTitle} line={W.unavailableLine(item.ai)} />}
      {item.outcome === 'refused' && <Banner tone="grey" Icon={Ban} title={W.refusedTitle} line={e.refusal?.message || W.refusedLine} />}
      {item.outcome === 'waiting' && <Banner tone="yellow" Icon={Clock} title={W.waitingTitle} line={W.waitingLine} />}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          {!refused && item.outcome !== 'waiting' && changes.length > 0 && (
            <section className={`${CARD} px-4 py-4 sm:px-5`} aria-label="El cambio">
              {changes.map((c) => (
                <div key={c.field} className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
                  {c.hidden ? <p className="font-sans text-[15px] text-ink md:col-span-3">{c.hiddenNote}</p> : (
                    <>
                      <div className="rounded-2xl bg-surface-muted px-4 py-3"><p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{item.outcome === 'undone' && textual ? W.restoredFrom(item.ai) : textual ? W.before : c.label}</p><p className="mt-1 whitespace-pre-line font-sans text-[16px] leading-[24px] text-ink">{c.before}</p></div>
                      <span aria-hidden="true" className="self-center text-center font-sans text-xl text-ink">→</span>
                      <div className="rounded-2xl bg-green-soft px-4 py-3"><p className="font-sans text-xs font-medium uppercase tracking-wide text-green-d">{textual ? W.now : 'Ahora'}</p><p className="mt-1 whitespace-pre-line font-sans text-[16px] font-medium leading-[24px] text-green-d">{c.after}</p></div>
                    </>
                  )}
                </div>
              ))}
            </section>
          )}
          <section className={`${CARD} px-4 py-2 sm:px-5`} aria-label="Detalles">
            {refused ? (
              <Facts rows={[
                [W.asked, askedWords(e.command)],
                [W.answer, item.outcome === 'unavailable' ? 'Esto no está disponible para esta cuenta.' : e.refusal?.message || '—'],
                [W.who, W.whoValue(item.ai)],
                [W.result, <Chip key="r" tone="grey">{item.outcome === 'unavailable' ? W.unavailable : W.refused}</Chip>],
              ]} />
            ) : (
              <Facts rows={[
                [W.property, listing.data ? <span key="p"><strong className="block font-medium">{listing.data.label}</strong><span className="text-ink-secondary">{[listing.data.place, listing.data.specsText].filter(Boolean).join(' · ')}</span></span> : item.listingId ? <Spinner key="s" size="sm" /> : '—'],
                [W.who, W.whoValue(item.ai)],
                [W.permission, `Publicaciones · ${approval ? 'Preparar' : 'Ejecutar'}`],
                [W.how, approval ? `${item.ai} lo preparó a las ${clock(approval.createdAtMs ?? now)} y tú lo aprobaste a las ${clock(approval.decidedAtMs ?? now)}` : `${item.ai} lo hizo a las ${e.at ? clock(e.at.getTime()) : '—'}, con tu sí en el chat`],
                [W.result, <Chip key="r" tone={item.outcome === 'undone' ? 'grey' : 'green'}>{item.outcome === 'undone' ? W.undoneChip : item.outcome === 'waiting' ? 'ESPERA TU RESPUESTA' : W.done}</Chip>],
              ]} />
            )}
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          {refused && <p className={`${CARD} flex items-start gap-3 px-4 py-4 font-sans text-[15px] text-ink`}><ShieldCheck className="mt-0.5 h-5 w-5 flex-none text-secondary" aria-hidden="true" />{W.noBuy}</p>}
          {item.outcome === 'waiting' && item.waitingApproval && (
            <section className={`${CARD} px-4 py-4`}><Link to={approvalPath(item.waitingApproval.id)} className={`${BTN_MAIN} w-full`}>{W.review}</Link></section>
          )}
          {(item.outcome === 'done' || item.outcome === 'undone') && (
            <section className={`${CARD} px-4 py-4 sm:px-5`}>
              <div className="flex flex-col gap-3">
                {item.outcome === 'undone'
                  ? <button type="button" disabled className={`${BTN_OFF} gap-2`}><Undo2 className="h-4 w-4" aria-hidden="true" />{W.undone}</button>
                  : canUndo
                    ? <button type="button" className={`${BTN_OUTLINE} gap-2`} onClick={() => { setError(null); setAsking(true) }}><Undo2 className="h-4 w-4" aria-hidden="true" />{W.undo}</button>
                    : <button type="button" disabled className={`${BTN_OFF} gap-2`}><Undo2 className="h-4 w-4" aria-hidden="true" />{W.undo}</button>}
                {blocked && item.listingId && <a href={`/app/listings/${item.listingId}/edit`} className={BTN_OUTLINE}>{W.editMyself}</a>}
                <p className="font-sans text-[14px] leading-[20px] text-ink">
                  {item.outcome === 'undone' ? W.undoneNote : blocked ? '' : canUndo ? W.undoWindow : W.undoGone}
                </p>
              </div>
            </section>
          )}
          {!refused && item.outcome !== 'waiting' && <p className={`${CARD} flex items-center gap-3 px-4 py-3 font-sans text-[14px] text-ink`}><ShieldCheck className="h-5 w-5 flex-none text-secondary" aria-hidden="true" />{W.noDelete}</p>}
        </aside>
      </div>

      <ConfirmDialog open={asking} title={W.undoTitle} body={undoWords(item)} confirmLabel={W.undo} tone="main" saving={busy} error={error} onConfirm={() => void undo()} onCancel={() => { setAsking(false); navigate(location.pathname, { replace: true, state: null }) }} />
    </AjustesShell>
  )
}

const askedWords = (c: string) => (({ 'listing.update': 'Cambiar una publicación', 'listing.setStatus': 'Cambiar el estado de una publicación', 'listing.delete': 'Quitar una publicación', 'listing.setAvailability': 'Cambiar la disponibilidad' }) as Record<string, string>)[c] ?? 'Una acción en tus publicaciones'

function Chip({ tone, children }: { tone: 'green' | 'grey'; children: React.ReactNode }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 font-sans text-[11px] font-medium uppercase tracking-[0.6px] ${tone === 'green' ? 'bg-green-soft text-green-d' : 'bg-surface-muted text-ink-secondary'}`}>{children}</span>
}

function Banner({ tone, Icon, title, line }: { tone: 'green' | 'yellow' | 'grey'; Icon: typeof Check; title: string; line: string }) {
  const bg = { green: 'bg-green-soft', yellow: 'bg-yellow-soft', grey: 'bg-surface-muted' }[tone]
  return (
    <div role="status" className={`mt-4 flex items-start gap-3 rounded-2xl px-4 py-3 ${bg}`}>
      <Icon className="mt-0.5 h-5 w-5 flex-none text-ink" aria-hidden="true" />
      <div className="min-w-0 font-sans text-[14px] leading-[20px] text-ink"><p className="font-medium">{title}</p><p>{line}</p></div>
    </div>
  )
}
