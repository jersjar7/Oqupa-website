// IA-30 / IA-32 — the title of Ajustes → Conexiones de IA and its four tabs (concept w-ia-ap-list, w-ia-act-list):
// Conexiones · Aprobaciones · N · Actividad de tu IA · Papelera. A tab shows only while what it opens is on.
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import { ACTIVITY_SWITCH } from '@/app/features/activity/activitySwitch'
import { PAPELERA_SWITCH } from '@/app/features/papelera/papeleraSwitch'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { TABS } from '@/app/features/aiApprovals/aiApprovalsWords'
import { pendingCount } from '@/app/features/aiApprovals/approvalsModel'
import { useApprovals, useCompanyInmId, useConnectionFacts } from '@/app/features/aiApprovals/useApprovals'
import { useSpendWaiting } from '@/app/features/studioVideo/spend/useSpend'

export const APPROVALS_PATH = `${AI_CONNECTIONS_PATH}/aprobaciones`
export const AI_ACTIVITY_PATH = `${AI_CONNECTIONS_PATH}/actividad`

export type AiTab = 'connections' | 'approvals' | 'activity'

export default function AiTabs({ active, title = 'Conexiones de IA' }: { active: AiTab; title?: string }) {
  const aiOn = useCapabilitySwitch(AI_CONNECTIONS_SWITCH)
  const activityOn = useCapabilitySwitch(ACTIVITY_SWITCH)
  const trashOn = useCapabilitySwitch(PAPELERA_SWITCH)
  const uid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const approvals = useApprovals(uid, aiOn, useCompanyInmId())
  const { facts, ready } = useConnectionFacts(aiOn ? uid : null)
  const spend = useSpendWaiting()
  const n = (approvals.data && ready ? pendingCount(approvals.data, facts, Date.now()) : 0) + spend.rows.length
  // On a phone the four tabs scroll sideways: the one she is on comes into view.
  const nav = useRef<HTMLElement>(null)
  useEffect(() => { nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }) }, [active])
  const base = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full px-4 font-sans text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary'
  const pill = (on: boolean) => `${base} ${on ? 'bg-white text-ink shadow-light' : 'text-ink-secondary hover:text-ink'}`
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h2 className="font-serif text-[22px] font-normal leading-[28px] text-ink md:text-[28px] md:leading-[34px]">{title}</h2>
      <nav ref={nav} aria-label={title} className="-mx-1 flex max-w-full gap-1 overflow-x-auto rounded-full bg-surface-muted p-1">
        <Link to={AI_CONNECTIONS_PATH} aria-current={active === 'connections' ? 'page' : undefined} className={pill(active === 'connections')}>{TABS.connections}</Link>
        {aiOn && (
          <Link to={APPROVALS_PATH} aria-current={active === 'approvals' ? 'page' : undefined} className={pill(active === 'approvals')}>
            {TABS.approvals}{n > 0 ? ` · ${n}` : ''}
          </Link>
        )}
        {activityOn && <Link to={AI_ACTIVITY_PATH} aria-current={active === 'activity' ? 'page' : undefined} className={pill(active === 'activity')}>{TABS.activity}</Link>}
        {trashOn && <Link to="/app/papelera" className={pill(false)}>{TABS.trash}</Link>}
      </nav>
    </div>
  )
}
