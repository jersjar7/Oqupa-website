// IA-32 — Ajustes → Conexiones de IA → Actividad de tu IA (concept w-ia-act-list, w-ia-act-filter, w-ia-act-denied, w-ia-act-admin):
// everything her AI did or asked, newest first, with filters and Deshacer where the server can reverse it. An administradora also
// has the company's view («Hecho por la IA de tu equipo»). Rows are the server's `activity` documents; nothing here writes one.
import { useMemo, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Ban, Clock, FileText, Pause, Play, Plug, Repeat, ShieldAlert, SlidersHorizontal, Sparkles, Tag, Trash2, Upload } from 'lucide-react'
import { Button, EmptyState, Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import AiTabs, { AI_ACTIVITY_PATH } from '@/app/features/aiConnections/AiTabs'
import { CARD } from '@/app/features/aiConnections/ConnectionsParts'
import { ACTIVITY_SWITCH } from '@/app/features/activity/activitySwitch'
import { useListingNames, useMyActivity } from '@/app/features/activity/hooks/useMyActivity'
import { useTeamCompanyActivityRows, useTeamPeopleNames } from './useAiActivity'
import { providerOfApproval } from '@/app/features/aiApprovals/approvalsModel'
import { useApprovals, useConnectionFacts } from '@/app/features/aiApprovals/useApprovals'
import { approvalPath } from '@/app/features/aiApprovals/ApprovalsPage'
import { useTeamConnections } from '@/app/features/aiTeam/useAiTeam'
import {
  buildFeed, canUndoAi, groupByDay, iconOf, inPeriod, matches, PERIODS, subLine, titleOf, type FeedItem, type Filter, type Icon, type PeriodId,
} from './aiActivityModel'
import { buildTeamFeed, type TeamItem } from './teamFeed'
import { FEED } from './aiActivityWords'
import { clock } from '@/app/features/aiApprovals/approvalsModel'

export const activityRowPath = (id: string) => `${AI_ACTIVITY_PATH}/${id}`
const ICONS: Record<Icon, typeof Upload> = { upload: Upload, file: FileText, tag: Tag, trash: Trash2, shield: ShieldAlert, ban: Ban, repeat: Repeat, clock: Clock }
const TEAM_ICONS = { pause: Pause, play: Play, plug: Plug, sliders: SlidersHorizontal, ai: Sparkles, ban: Ban }
const SELECT = 'min-h-11 rounded-full border border-border bg-white px-4 font-sans text-[15px] font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary'
const chipCls = (on: boolean) => `inline-flex min-h-11 items-center rounded-full px-4 font-sans text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${on ? 'bg-secondary text-white' : 'bg-white text-ink border border-border hover:bg-cream-strong'}`

export default function AiActivityPage() {
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const actOn = useCapabilitySwitchState(ACTIVITY_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ctx, ready } = useAccountContext()
  const location = useLocation()
  const [view, setView] = useState<'mine' | 'team'>('mine')
  if (aiOn === false || actOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || actOn === 'loading' || !isInitialized || !ready) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />
  const admin = ctx && ctx.kind === 'member' && ctx.role === 'admin' ? ctx : null
  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <AiTabs active="activity" />
      {admin && (
        <div role="group" aria-label="Qué actividad ver" className="mt-5 flex w-fit gap-1 rounded-full bg-surface-muted p-1">
          {(['mine', 'team'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={`min-h-11 rounded-full px-5 font-sans text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${view === v ? 'bg-white text-ink shadow-light' : 'text-ink-secondary'}`}>
              {v === 'mine' ? FEED.mine : admin.inmName}
            </button>
          ))}
        </div>
      )}
      {admin && view === 'team' ? <TeamView uid={firebaseUser.uid} inmId={admin.inmId} inmName={admin.inmName} /> : <MineView uid={firebaseUser.uid} />}
    </AjustesShell>
  )
}

function MineView({ uid }: { uid: string }) {
  const rows = useMyActivity(uid, true)
  const approvals = useApprovals(uid, true)
  const { facts } = useConnectionFacts(uid)
  const [filter, setFilter] = useState<Filter>('all')
  const [conn, setConn] = useState<string>('all')
  const [period, setPeriod] = useState<PeriodId>('all')
  const names = useListingNames(rows.data)
  const now = Date.now()
  const feed = useMemo(
    () => buildFeed(rows.data ?? [], approvals.data ?? [], (a) => providerOfApproval(a, facts)),
    [rows.data, approvals.data, facts],
  )
  const providers = [...new Set(feed.map((i) => i.ai).filter((a) => a !== 'Tu IA'))]
  const shown = feed.filter((i) => matches(i, filter) && (conn === 'all' || i.ai === conn) && inPeriod(i.at, period, now))
  const code = (rows.error as { code?: string } | null)?.code
  const label = (i: FeedItem) => (i.listingId ? names[i.listingId]?.label ?? '' : '')

  return (
    <>
      <h3 className="mt-6 font-serif text-[22px] font-normal leading-[28px] text-ink">{FEED.title}</h3>
      <p className="mt-0.5 font-sans text-[15px] text-ink-secondary">{FEED.sub}</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filtrar" className="flex flex-wrap gap-2">
          {(Object.keys(FEED.filters) as Filter[]).map((f) => <button key={f} type="button" aria-pressed={filter === f} className={chipCls(filter === f)} onClick={() => setFilter(f)}>{FEED.filters[f]}</button>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label={FEED.connection} className={SELECT} value={conn} onChange={(e) => setConn(e.target.value)}>
            <option value="all">{FEED.connection}: {FEED.allConnections}</option>
            {providers.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select aria-label="Período" className={SELECT} value={period} onChange={(e) => setPeriod(e.target.value as PeriodId)}>
            {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
      </div>

      {rows.isLoading ? <div className="mt-8 flex justify-center"><Spinner size="lg" /></div>
        : rows.error ? (
          code === 'permission-denied' || code === 'failed-precondition'
            ? <EmptyState className="mt-8" icon="lock" tone="muted" title={FEED.notYet} line="" />
            : <div role="alert" className={`${CARD} mt-4 px-5 py-5`}><p className="font-sans text-[15px] text-ink">{FEED.loadFailed}</p><div className="mt-3"><Button type="button" variant="outline" size="sm" onClick={() => void rows.refetch()}>{FEED.retry}</Button></div></div>
        ) : shown.length === 0 ? (
          <div className={`${CARD} mt-4 px-5 py-6`}>
            <p className="font-sans text-[16px] font-medium text-ink">{feed.length === 0 ? FEED.empty : FEED.emptyFiltered}</p>
            {feed.length === 0 && <p className="mt-1 font-sans text-[14px] text-ink-secondary">{FEED.emptyHelp}</p>}
          </div>
        ) : (
          <div className={`${CARD} mt-4 px-4 py-2 sm:px-5`}>
            {groupByDay(shown, now).map((g) => (
              <section key={g.heading} aria-label={g.heading} className="border-b border-border py-2 last:border-b-0">
                <h4 className="pt-2 font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{g.heading}</h4>
                <ul>{g.items.map((i) => <FeedRow key={i.id} item={i} label={label(i)} uid={uid} />)}</ul>
              </section>
            ))}
          </div>
        )}
    </>
  )
}

function FeedRow({ item, label, uid }: { item: FeedItem; label: string; uid: string }) {
  const Icon = ICONS[iconOf(item)]
  const bad = item.outcome === 'refused'
  const undoable = canUndoAi(item.event, uid)
  const to = item.waitingApproval ? approvalPath(item.waitingApproval.id) : activityRowPath(item.id)
  const time = item.at ? clock(item.at.getTime()) : '—'
  return (
    <li className="border-b border-border last:border-b-0">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3.5">
        <span className="w-12 flex-none pt-1 font-sans text-[15px] text-ink-secondary">{time}</span>
        <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${bad ? 'bg-red-soft text-error-strong' : item.outcome === 'unavailable' ? 'bg-surface-muted text-ink' : 'bg-green-soft text-secondary'}`} aria-hidden="true"><Icon className="h-5 w-5" /></span>
        <Link to={to} className="min-w-0 flex-1 basis-56 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
          <span className="block font-sans text-[16px] font-medium leading-[22px] text-ink">{titleOf(item)}</span>
          <span className="block font-sans text-[14px] leading-[20px] text-ink-secondary">{subLine(item, label)}</span>
        </Link>
        <span className="ml-auto flex flex-none items-center">
          {item.outcome === 'refused' && <span className="rounded-full bg-red-soft px-2.5 py-1 font-sans text-[11px] font-medium uppercase tracking-[0.6px] text-error-strong">{FEED.refused}</span>}
          {item.outcome === 'unavailable' && <span className="rounded-full bg-surface-muted px-2.5 py-1 font-sans text-[11px] font-medium uppercase tracking-[0.6px] text-ink-secondary">{FEED.unavailable}</span>}
          {item.outcome === 'waiting' && <span className="rounded-full bg-yellow-soft px-2.5 py-1 font-sans text-[11px] font-medium uppercase tracking-[0.6px] text-ink">{FEED.waiting}</span>}
          {item.outcome === 'undone' && <span className="rounded-full bg-surface-muted px-2.5 py-1 font-sans text-[11px] font-medium uppercase tracking-[0.6px] text-ink-secondary">{FEED.undone}</span>}
          {item.outcome === 'done' && undoable && <Link to={activityRowPath(item.id)} state={{ confirm: true }} className="inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-md">{FEED.undo}</Link>}
        </span>
      </div>
    </li>
  )
}

function TeamView({ uid, inmId, inmName }: { uid: string; inmId: string; inmName: string }) {
  const rows = useTeamCompanyActivityRows(inmId)
  const people = useTeamPeopleNames(inmId)
  const { state } = useTeamConnections(inmId)
  const names = useListingNames(rows.data)
  const now = Date.now()
  const conns = state.kind === 'ready' ? Object.fromEntries(state.read.rows.map((r) => [r.connectionId, { name: r.memberName ?? 'una persona del equipo', ai: r.providerName }])) : {}
  const items = useMemo(
    () => buildTeamFeed(rows.data ?? [], uid, { people: people.data ?? {}, connections: conns }, (id) => (id ? names[id]?.label ?? '' : '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows.data, people.data, state, names, uid],
  )
  const [filter, setFilter] = useState<Filter>('all')
  const shown = items.filter((i) => filter === 'all' || (filter === 'refused' ? i.refused : filter === 'changes' ? !i.refused : false))
  const groups = groupByDay(shown, now)
  return (
    <>
      <h3 className="mt-6 font-serif text-[22px] font-normal leading-[28px] text-ink">{FEED.teamTitle}</h3>
      <p className="mt-0.5 font-sans text-[15px] text-ink-secondary">{FEED.teamSub(inmName)}</p>
      <div role="group" aria-label="Filtrar" className="mt-4 flex flex-wrap gap-2">
        {(['all', 'changes', 'refused'] as Filter[]).map((f) => <button key={f} type="button" aria-pressed={filter === f} className={chipCls(filter === f)} onClick={() => setFilter(f)}>{FEED.filters[f]}</button>)}
      </div>
      {rows.isLoading ? <div className="mt-8 flex justify-center"><Spinner size="lg" /></div>
        : rows.error ? <div role="alert" className={`${CARD} mt-4 px-5 py-5`}><p className="font-sans text-[15px] text-ink">{FEED.loadFailed}</p></div>
        : shown.length === 0 ? <div className={`${CARD} mt-4 px-5 py-6`}><p className="font-sans text-[16px] font-medium text-ink">{FEED.empty}</p></div>
        : (
          <div className={`${CARD} mt-4 px-4 py-2 sm:px-5`}>
            {groups.map((g) => (
              <section key={g.heading} aria-label={g.heading} className="border-b border-border py-2 last:border-b-0">
                <h4 className="pt-2 font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{g.heading}</h4>
                <ul>{g.items.map((t) => <TeamRow key={t.id} t={t} />)}</ul>
              </section>
            ))}
          </div>
        )}
      <p className="mt-4 font-sans text-[14px] text-ink-secondary">{FEED.teamNote}</p>
    </>
  )
}

function TeamRow({ t }: { t: TeamItem }) {
  const Icon = TEAM_ICONS[t.icon]
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-border py-3.5 last:border-b-0">
      <span className="w-12 flex-none pt-1 font-sans text-[15px] text-ink-secondary">{t.at ? clock(t.at.getTime()) : '—'}</span>
      <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${t.refused ? 'bg-red-soft text-error-strong' : 'bg-green-soft text-secondary'}`} aria-hidden="true"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1 basis-56">
        <span className="block font-sans text-[16px] font-medium leading-[22px] text-ink">{t.title}</span>
        <span className="block font-sans text-[14px] text-ink-secondary">{[t.who, t.ai].filter(Boolean).join(' · ')}</span>
        {t.sub && <span className="block font-sans text-[14px] text-ink-secondary">{t.sub}</span>}
      </span>
      {t.refused && <span className="ml-auto rounded-full bg-red-soft px-2.5 py-1 font-sans text-[11px] font-medium uppercase tracking-[0.6px] text-error-strong">{FEED.refused}</span>}
    </li>
  )
}
