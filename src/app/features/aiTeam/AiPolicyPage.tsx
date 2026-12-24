// IA-24 — Política de la inmobiliaria (concept w-ia-policy). What the server keeps is ONE ceiling (Ver / Preparar / Ejecutar, or
// off) for every connection of the company plus the groups kept, so the drawn grid is shown as that: the three mode headers set
// the ceiling, the box before each group keeps or removes it, and the cells show what results. Lowering applies at once: the
// server reads the policy on every request. (Per-group ceilings would need the permission engine to change: decision for Jerson.)
import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Check, Lock, UserMinus } from 'lucide-react'
import { BackLink, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import NotFoundPage from '@/pages/NotFoundPage'
import { GROUP_ROWS } from '@/app/features/aiConsent/consentWords'
import { BTN_MAIN, CARD, TextLink } from '@/app/features/aiConnections/ConnectionsParts'
import { AI_TEAM_PATH } from './aiTeamPaths'
import { policyCells, policyFromRead, tapPolicyMode, type CellState, type PolicyMax } from './aiTeamModel'
import { readTeamConnections, saveAiPolicy } from './aiTeamService'
import { POLICY as W } from './aiTeamWords'
import { useAdminInmobiliaria, useTeamConnections } from './useAiTeam'
import { PAGE } from './AiTeamPage'

const MODES = ['ver', 'preparar', 'ejecutar'] as const

export default function AiPolicyPage() {
  return <ToastProvider><Policy /></ToastProvider>
}

function Policy() {
  const admin = useAdminInmobiliaria()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const inmId = admin.kind === 'admin' ? admin.inmId : null
  const { state } = useTeamConnections(inmId)
  const [draft, setDraft] = useState<{ maxMode: PolicyMax; groups: string[] } | null>(null)
  /** What she started from: if the server's policy is different when she saves, someone else changed it meanwhile. */
  const [base, setBase] = useState<{ maxMode: PolicyMax; groups: string[] } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useSetPageMeta({ title: 'Equipo' })
  useEffect(() => { if (state.kind === 'ready' && draft === null) { setDraft(policyFromRead(state.read.policy)); setBase(policyFromRead(state.read.policy)) } }, [state, draft])

  if (admin.kind === 'off') return <NotFoundPage />
  if (admin.kind === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (admin.kind === 'signedOut') return <Navigate to="/app/login" state={{ from: location }} replace />
  if (admin.kind === 'notAdmin') return <Navigate to="/app/profile" replace />
  const back = <BackLink to={AI_TEAM_PATH}>{W.back}</BackLink>
  if (state.kind === 'failed') return <div className={PAGE}>{back}<p role="alert" className="mt-4 font-sans text-[15px] text-ink">{W.loadFailed}</p></div>
  if (state.kind === 'loading' || !draft) return <div className={PAGE}><div className="flex justify-center py-10"><Spinner size="lg" /></div></div>

  const inm = state.read.inmName || 'la inmobiliaria'
  const cells = policyCells({ maxMode: draft.maxMode, groups: draft.groups })

  async function save() {
    if (!inmId || !draft || saving) return
    setSaving(true); setError(null)
    const now = await readTeamConnections(inmId)
    if (now.ok && base && !samePolicy(policyFromRead(now.value.policy), base)) {
      const fresh = policyFromRead(now.value.policy)
      setBase(fresh); setDraft(fresh); setSaving(false); setError(W.changed)
      return
    }
    const r = await saveAiPolicy(inmId, draft)
    setSaving(false)
    if (!r.ok) { setError(r.message || W.failed); return }
    toast.show({ kind: 'done', message: r.value.changed ? W.saved : W.unchanged })
    navigate(AI_TEAM_PATH)
  }

  return (
    <div className={PAGE}>
      {back}
      <h2 className="mt-2 font-serif text-[28px] font-normal leading-[34px] text-ink md:text-[32px] md:leading-[38px]">{W.title}</h2>
      <p className="mt-1 max-w-3xl font-sans text-[15px] leading-[22px] text-ink-secondary">{W.sub(inm)}</p>

      <section className={`${CARD} mt-4 overflow-hidden`} aria-label={W.title}>
        <div className="grid grid-cols-[minmax(0,1fr)_repeat(3,58px)] items-center gap-x-1 border-b border-border px-3 py-3 font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary sm:grid-cols-[minmax(0,1fr)_repeat(3,104px)] sm:px-5">
          <span>{W.colGroup}</span>
          {MODES.map((m) => (
            <button key={m} type="button" aria-pressed={draft.maxMode === m} aria-label={W.modeHelp(W.modes[m])}
              onClick={() => setDraft({ ...draft, maxMode: tapPolicyMode(draft.maxMode, m) })}
              className={`min-h-11 rounded-full px-0.5 text-center font-sans text-[10px] font-medium uppercase tracking-normal sm:px-1 sm:text-xs sm:tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${draft.maxMode === m ? 'bg-green-soft text-secondary' : 'text-ink-secondary hover:text-secondary'}`}>
              {W.modes[m]}
            </button>
          ))}
        </div>
        <ul>
          {GROUP_ROWS.map((r) => {
            const c = cells[r.group as keyof typeof cells]
            const kept = draft.groups.includes(r.group)
            return (
              <li key={r.group} className="grid min-h-16 grid-cols-[minmax(0,1fr)_repeat(3,58px)] items-center gap-x-1 border-b border-border px-3 py-2 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_repeat(3,104px)] sm:px-5">
                <button type="button" role="checkbox" aria-checked={kept} aria-label={W.groupOn(r.label)}
                  onClick={() => setDraft({ ...draft, groups: kept ? draft.groups.filter((g) => g !== r.group) : [...draft.groups, r.group] })}
                  className="flex min-h-11 items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
                  <Box on={kept} />
                  <span className="min-w-0 font-sans text-[14px] font-medium leading-[18px] text-ink sm:text-[15px]">{r.label}</span>
                </button>
                {MODES.map((m) => <span key={m} className="flex justify-center"><Cell state={c[m]} label={`${r.label}: ${W.modes[m]}`} /></span>)}
              </li>
            )
          })}
        </ul>
      </section>
      <p className="mt-3 font-sans text-[15px] text-ink">{W.lowering} {W.raising}</p>

      <div className={`${CARD} mt-4 flex items-center gap-3 px-4 py-4 sm:px-5`}>
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-green-soft text-secondary"><UserMinus className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-sans text-[15px] font-medium text-ink">{W.roleTitle}</p>
          <p className="font-sans text-[14px] text-ink-secondary">{W.roleSub}</p>
        </div>
        <span className="flex items-center gap-2 font-sans text-[14px] text-ink-secondary"><Lock className="h-4 w-4" aria-hidden="true" />{W.always}</span>
      </div>

      {error && <p role="alert" className="mt-3 font-sans text-[15px] text-error-strong">{error}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <TextLink to={AI_TEAM_PATH}>{W.cancel}</TextLink>
        <button type="button" className={BTN_MAIN} disabled={saving} onClick={() => void save()}>{saving ? W.saving : W.save}</button>
      </div>
    </div>
  )
}

const samePolicy = (a: { maxMode: string; groups: string[] }, b: { maxMode: string; groups: string[] }) =>
  a.maxMode === b.maxMode && [...a.groups].sort().join() === [...b.groups].sort().join()

function Box({ on }: { on: boolean }) {
  return <span aria-hidden="true" className={`inline-flex size-6 flex-none items-center justify-center rounded-[7px] ${on ? 'bg-secondary text-white' : 'bg-white inset-ring-2 inset-ring-separator'}`}>{on && <Check className="h-4 w-4" strokeWidth={3} />}</span>
}

function Cell({ state, label }: { state: CellState; label: string }) {
  if (state === 'none') return <span aria-label={`${label}: no existe`} className="font-sans text-ink-tertiary">—</span>
  return (
    <span role="img" aria-label={`${label}: ${state === 'on' ? 'permitido' : 'no permitido'}`}
      className={`inline-flex size-6 items-center justify-center rounded-[7px] ${state === 'on' ? 'bg-secondary text-white' : 'bg-white inset-ring-2 inset-ring-separator'}`}>
      {state === 'on' && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
    </span>
  )
}
