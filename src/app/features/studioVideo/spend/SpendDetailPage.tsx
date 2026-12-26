// STU-SPEND-APPROVAL — an administrator reads a member's request to create a video and answers it (concept w-sb4-c5-aprobacion, built for
// an asesor instead of ChatGPT): «Así será el video», «Lo pidió», Costo and saldo, APROBAR Y CREAR VIDEO / RECHAZAR. A request that is
// no longer waiting says how it ended; the page shows only what the server confirmed (it reads again after every answer).
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Ban, Check, Clock, TriangleAlert } from 'lucide-react'
import { BackLink, Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useQueryClient } from '@tanstack/react-query'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH } from '@/app/features/aiHelp/aiHelpWords'
import AiTabs, { APPROVALS_PATH } from '@/app/features/aiConnections/AiTabs'
import { BTN_MAIN, BTN_OFF, BTN_OUTLINE, CARD } from '@/app/features/aiConnections/ConnectionsParts'
import { Facts } from '@/app/features/aiApprovals/ApprovalParts'
import { atTime } from '@/app/features/aiApprovals/approvalsModel'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { fullSize, thumbnail } from '@/lib/imageUrl'
import { spendApprove, spendReject } from '../studioVideoApi'
import { loadVideoListing, type VideoListing } from '../request/videoListings'
import { useSpendOne, isAdminAccess } from './useSpend'
import { DETAIL as W, ENDED, refusedWords } from './spendWords'

const TONE = { green: 'bg-green-soft', grey: 'bg-surface-muted', yellow: 'bg-yellow-soft', red: 'bg-red-soft' } as const
const ICON = { approved: Check, rejected: Ban, expired: Clock, superseded: Clock, stale: TriangleAlert } as const

export default function SpendDetailPage() {
  const { quoteId = '' } = useParams()
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ready } = useAccountContext()
  const location = useLocation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const one = useSpendOne(quoteId)
  const access = one.access
  const r = one.data ?? null
  const [listing, setListing] = useState<VideoListing | null>(null)
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const keys = useRef<{ approve?: string; reject?: string }>({})
  const inFlight = useRef(false)

  useEffect(() => {
    const id = r?.video?.listingId
    if (!id) return
    let stopped = false
    void loadVideoListing(id).then((l) => { if (!stopped) setListing(l) }, () => {})
    return () => { stopped = true }
  }, [r?.video?.listingId])

  if (!isInitialized || !ready || access.status === 'loading') return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />
  if (access.status === 'off' || !access.company) return <NotFoundPage />

  const back = <BackLink to={APPROVALS_PATH}>{W.back}</BackLink>
  const shell = (children: React.ReactNode) => <AjustesShell activeTo={AI_CONNECTIONS_PATH}><AiTabs active="approvals" /><div className="mt-5">{back}</div>{children}</AjustesShell>
  if (one.isLoading) return shell(<div className="mt-8 flex justify-center"><Spinner size="lg" /></div>)
  if (one.isError) return shell(<div role="alert" className="mt-4"><p className="font-sans text-[15px] text-ink">{W.loadFailed}</p><button type="button" className={`${BTN_OUTLINE} mt-3`} onClick={() => void one.refetch()}>{W.retry}</button></div>)
  if (!r) return shell(<p role="alert" className="mt-4 font-sans text-[15px] text-ink">{W.notFound}</p>)

  const admin = isAdminAccess(access)
  const inm = access.company.inmName
  const now = Date.now()
  const live = r.state === 'pending'
  const v = r.video
  const short = r.balance !== null && r.balance < r.credits
  const ctx = { accountKey: access.accountKey, uid: access.uid }
  const ended = r.state !== 'pending' ? ENDED[r.state] : null
  const Icon = r.state !== 'pending' ? ICON[r.state] : Check

  async function decide(kind: 'approve' | 'reject') {
    if (inFlight.current || !r) return
    inFlight.current = true
    setBusy(kind); setError(null)
    const key = (keys.current[kind] ??= newIdempotencyKey())
    const approved = kind === 'approve' ? await spendApprove(ctx, r.quoteId, key) : null
    const out = approved ?? (await spendReject(ctx, r.quoteId, key))
    inFlight.current = false
    setBusy(null)
    if (out.ok || out.code !== 'error') delete keys.current[kind] // an answer from the server ends this try; a lost answer is retried with the same key
    await qc.invalidateQueries({ queryKey: ['studioSpend'] })
    if (!out.ok) { setError(kind === 'approve' ? refusedWords(out.code) : out.code === 'error' ? W.rejectFailed : refusedWords(out.code)); return }
    if (kind === 'reject') { navigate(APPROVALS_PATH); return }
    // After her yes, the administrator sees «Creando tu video» too.
    if (approved && approved.ok && approved.projectId) navigate(`/app/estudio/creando/${encodeURIComponent(approved.projectId)}/${encodeURIComponent(approved.jobId)}`)
  }

  const cover = listing?.photoRef ?? null
  const askedRows: Array<[string, React.ReactNode]> = [[W.role, W.roleValue], ['Pedido', atTime(r.createdAt, now)], [live ? 'Vence' : 'Venció', atTime(r.expiresAt, now)]]
  const videoRows: Array<[string, React.ReactNode]> = v ? [
    [W.property, listing?.title ?? '—'],
    [W.format, W.formatValue(v.shape)],
    [W.photos, W.photosValue(v.photoCount, v.aiPhotos)],
    ...(v.presenter ? [[W.presents, W.presenter[v.presenter]] as [string, React.ReactNode]] : []),
    [W.includes, W.includesValue(v.options, inm)],
    [W.label, v.options.aiLabelWholeVideo ? W.labelOn : W.labelOff],
    v.bestOf || !v.userLine ? [W.best, v.bestOf || W.bestNone] : [W.oldLine, v.userLine],
  ] : []

  return shell(
    <>
      <h2 className="mt-1 font-serif text-[26px] font-normal leading-[32px] text-ink md:text-[32px] md:leading-[38px]">{W.heading(r.requestedBy.name)}</h2>
      <p className="mt-1 font-sans text-[15px] text-ink-secondary">{W.asked(atTime(r.createdAt, now))}{live ? ` · ${W.expiresAt(atTime(r.expiresAt, now))}` : ''}</p>

      {ended && (
        <div role="status" className={`mt-4 flex items-start gap-3 rounded-2xl px-4 py-3 ${TONE[ended.tone]}`}>
          <Icon className="mt-0.5 h-5 w-5 flex-none text-ink" aria-hidden="true" />
          <div className="min-w-0 font-sans text-[14px] leading-[20px] text-ink"><p className="font-medium">{ended.title}</p><p>{ended.line}</p></div>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className={`${CARD} px-4 py-4 sm:px-5 ${live ? '' : 'opacity-80'}`} aria-labelledby="spend-looks">
          <h3 id="spend-looks" className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{W.looksLike}</h3>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row">
            {v && (
              <div data-testid="spend-poster" data-shape={v.shape} className={`relative shrink-0 self-start overflow-hidden rounded-2xl bg-surface-muted ${v.shape === 'landscape' ? 'aspect-video w-full sm:w-[220px]' : 'aspect-[9/16] w-[120px]'}`}>
                {cover && <img src={v.shape === 'landscape' ? fullSize(cover) : thumbnail(cover)} alt="" className="size-full object-cover" />}
                <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink/70 px-1.5 py-0.5 font-sans text-[11px] font-medium text-white">{v.shape === 'landscape' ? '16:9' : '9:16'}</span>
              </div>
            )}
            <div className="min-w-0 flex-1"><Facts rows={videoRows} /></div>
          </div>
        </section>

        <aside className="flex min-w-0 flex-col gap-4">
          <section className={`${CARD} px-4 py-4 sm:px-5`} aria-labelledby="spend-asked">
            <h3 id="spend-asked" className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{W.askedBy}</h3>
            <p className="mt-2 font-sans text-[17px] font-medium text-ink">{r.requestedBy.name ?? 'Alguien de tu equipo'}</p>
            <p className="font-sans text-[14px] text-ink-secondary">{W.account(inm)}</p>
            <div className="mt-2"><Facts rows={askedRows} /></div>
          </section>

          <section className={`${CARD} px-4 py-4 sm:px-5`} aria-label="Decidir">
            <div data-testid="spend-cost" className="rounded-2xl bg-white p-4 inset-ring-[1.5px] inset-ring-separator">
              <p className="flex items-baseline justify-between gap-3"><span className="font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.cost}</span><span className="font-serif text-[26px] font-normal leading-8 text-ink">{W.credits(r.credits)}</span></p>
              {r.balance !== null && (
                <dl className="mt-3 flex flex-col gap-2 border-t border-separator/50 pt-3 font-sans text-sm">
                  <div className="flex justify-between gap-3"><dt className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.balance(inm)}</dt><dd className="shrink-0 whitespace-nowrap font-bold text-ink">{W.credits(r.balance)}</dd></div>
                  {live && !short && <div className="flex justify-between gap-3"><dt className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.balanceAfter}</dt><dd className="shrink-0 whitespace-nowrap font-bold text-ink">{W.credits(r.balance - r.credits)}</dd></div>}
                </dl>
              )}
            </div>
            {live && <p className="mt-3 font-sans text-sm leading-5 text-ink">{W.note}</p>}
            {live && short && <p role="status" className="mt-3 rounded-xl bg-yellow-soft px-3 py-2.5 font-sans text-sm leading-5 text-ink">{W.notEnough}</p>}
            <div className="mt-4 flex flex-col gap-3">
              {live && admin ? (
                <>
                  {short ? <button type="button" disabled className={BTN_OFF}>{W.approve}</button>
                    : <button type="button" className={BTN_MAIN} disabled={busy !== null} onClick={() => void decide('approve')}>{busy === 'approve' ? W.approving : W.approve}</button>}
                  <button type="button" className={BTN_OUTLINE} disabled={busy !== null} onClick={() => void decide('reject')}>{busy === 'reject' ? W.rejecting : W.reject}</button>
                </>
              ) : (
                <>
                  {r.state === 'approved' && r.projectId && r.jobId && <Link to={`/app/estudio/creando/${encodeURIComponent(r.projectId)}/${encodeURIComponent(r.jobId)}`} className={BTN_MAIN}>{W.seeVideo}</Link>}
                  <button type="button" className={BTN_OUTLINE} onClick={() => navigate(APPROVALS_PATH)}>{W.close}</button>
                </>
              )}
            </div>
            {error && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{error}</p>}
          </section>
        </aside>
      </div>
    </>,
  )
}
