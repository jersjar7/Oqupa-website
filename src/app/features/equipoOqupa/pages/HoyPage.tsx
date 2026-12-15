import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useAuthStore } from '@/stores/authStore'
import { OpsError, opsApi } from '../opsApi'
import {
  areaLabel, caseHref, dueLabel, dueToday, isQueueArea, kindLabel, QUEUE_INFO, queueAreasOf, subjectLine,
  teamAreasOf, todayLine, type QueueArea,
} from '../opsWords'
import { takeResult } from '../takeWords'
import { mergedRows, useOpsQueues, type AreaState, type QueueRow } from '../useOpsQueues'
import {
  DuePill, EmptyQueue, HolderMark, NoAccess, Panel, ServerError, SignInAgain, ToolsOff,
} from '../components/QueueStates'
import { AuditNote, KindIcon, TeamHomeTabs } from '../components/TeamHomeBits'

/**
 * PUB-28 — Hoy, the team's first page (concept M1, w-ops-home): what is due
 * first across the person's own queues, ordered strictly by the business-day
 * deadline the server computed, with TOMAR on rows nobody holds. Only the
 * areas people.ts gives this person are asked for; the server checks each
 * again and logs every opening.
 */
export default function HoyPage() {
  return (
    <ToastProvider>
      <Hoy />
    </ToastProvider>
  )
}

const FIRST = 6

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

function Hoy() {
  const now = useNow()
  useSetPageMeta({ title: 'Hoy', subtitle: todayLine(now) })
  const { user } = useAuthStore()
  const toast = useToast()
  const [params] = useSearchParams()
  const areas = useMemo(() => queueAreasOf(user?.email), [user?.email])
  const { states, reload } = useOpsQueues(areas)
  const [showAll, setShowAll] = useState(false)
  const [taking, setTaking] = useState<string | null>(null)

  const colaParam = params.get('cola')
  const cola: QueueArea | null = isQueueArea(colaParam) && areas.includes(colaParam) ? colaParam : null

  const all = mergedRows(states)
  const rows = cola ? all.filter((r) => r.area === cola) : all
  const list = Object.values(states)
  const loading = list.some((s) => s.status === 'loading')
  const failed = areas.filter((a) => states[a]?.status === 'error')
  const truncated = areas.filter((a) => { const s = states[a]; return s?.status === 'ok' && s.truncated })

  const take = async (row: QueueRow) => {
    setTaking(row.caseId)
    try {
      const out = await opsApi.take(row.caseId)
      const said = takeResult(out)
      toast.show({ kind: said.kind, message: said.message })
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos tomar el caso.' })
    } finally {
      setTaking(null)
      // Either way the row now shows who holds it — you, or whoever was first.
      void reload(row.area)
    }
  }

  // No queue areas at all: say which areas the person has, if any.
  if (areas.length === 0) {
    const others = teamAreasOf(user?.email)
    return (
      <Page>
        <Panel>
          {others.length ? (
            <EmptyQueue line={`Tus áreas (${others.map(areaLabel).join(', ')}) no tienen casos con plazo.`} />
          ) : <NoAccess />}
        </Panel>
      </Page>
    )
  }
  if (list.length > 0 && list.every((s) => s.status === 'off')) {
    return <Page><Panel><ToolsOff /></Panel></Page>
  }
  if (list.some((s) => s.status === 'signin')) {
    return <Page><Panel><SignInAgain /></Panel></Page>
  }
  if (list.length > 0 && list.every((s) => s.status === 'denied')) {
    return <Page><Panel><NoAccess /></Panel></Page>
  }
  if (!loading && failed.length === areas.length) {
    return <Page><Panel><ServerError onRetry={() => void reload()} /></Panel></Page>
  }

  const open = all.length
  const today = all.filter((r) => dueToday(r.dueAt, now))
  const late = all.filter((r) => typeof r.dueAt === 'number' && r.dueAt < now)
  const queuesWithCases = new Set(all.map((r) => r.area)).size
  const shown = showAll ? rows : rows.slice(0, FIRST)

  return (
    <Page>
      <Panel className="p-0! sm:p-0!">
        <dl className="grid grid-cols-3 divide-x divide-border">
          <Stat label="Por revisar" value={loading ? '—' : String(open)} line={loading ? '' : queuesWithCases === 1 ? 'en 1 cola' : `en ${queuesWithCases} colas`} />
          <Stat label="Vencen hoy" value={loading ? '—' : String(today.length)} line={loading ? '' : today.length ? 'antes de que termine el día' : 'ninguno'} />
          <Stat label="Vencidos" value={loading ? '—' : String(late.length)} line={loading ? '' : late.length ? 'van primero en la lista' : 'ninguno'} urgent={late.length > 0} />
        </dl>
      </Panel>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel aria-labelledby="hoy-first">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 id="hoy-first" className="font-serif text-[22px] font-normal text-ink">
              {cola ? QUEUE_INFO[cola].title : 'Lo que vence primero'}
            </h2>
            {cola ? (
              <Link to="/app/equipo-oqupa" className="text-sm font-medium text-secondary underline-offset-2 hover:underline">Todas las colas</Link>
            ) : (
              <span className="font-serif text-xs font-light italic text-ink-tertiary">Ordenado por plazo</span>
            )}
          </div>

          {failed.length > 0 && (
            <div role="status" className="mt-4 flex flex-wrap items-center gap-3 rounded-[14px] bg-yellow-soft px-4 py-2.5 text-[14.5px] text-ink">
              <span className="min-w-0 flex-1">No pudimos cargar {failed.map((a) => QUEUE_INFO[a].title).join(', ')}. Los plazos siguen corriendo.</span>
              <Button variant="outline" size="sm" onClick={() => failed.forEach((a) => void reload(a))}>Reintentar</Button>
            </div>
          )}

          {loading && rows.length === 0 ? (
            <ul aria-hidden="true" className="mt-3 divide-y divide-border">
              {[0, 1, 2].map((i) => (
                <li key={i} className="flex items-center gap-3 py-3.5">
                  <span className="h-9 w-9 rounded-full bg-surface-strong" />
                  <span className="h-4 flex-1 rounded bg-surface-muted" />
                </li>
              ))}
            </ul>
          ) : rows.length === 0 ? (
            <EmptyQueue line="Lo nuevo aparece aquí solo." />
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {shown.map((r) => (
                <CaseRow key={r.caseId} row={r} now={now} taking={taking === r.caseId} onTake={() => void take(r)} />
              ))}
            </ul>
          )}

          {!showAll && rows.length > FIRST && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-3 inline-flex min-h-11 items-center gap-1 font-sans text-sm font-medium text-secondary hover:underline"
            >
              Ver los {rows.length} <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
          {truncated.length > 0 && (
            <p className="mt-3 text-sm text-ink-secondary">
              {truncated.map((a) => QUEUE_INFO[a].title).join(', ')}: se muestran los 200 que vencen primero.
            </p>
          )}
        </Panel>

        <Panel aria-labelledby="hoy-colas" className="self-start">
          <h2 id="hoy-colas" className="font-serif text-[22px] font-normal text-ink">Colas</h2>
          <ul className="mt-2 divide-y divide-border">
            {areas.map((a) => <QueueLine key={a} area={a} state={states[a]} active={cola === a} />)}
          </ul>
        </Panel>
      </div>

      <AuditNote />
    </Page>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TeamHomeTabs />
      {children}
    </div>
  )
}

function Stat({ label, value, line, urgent = false }: { label: string; value: string; line: string; urgent?: boolean }) {
  return (
    <div className="min-w-0 px-3 py-4 sm:px-6 sm:py-5">
      <dt className="font-sans text-[12px] font-medium uppercase leading-4 tracking-[0.6px] text-ink-secondary sm:text-sm">{label}</dt>
      <dd className={`mt-1 font-serif text-[28px] font-normal leading-9 [font-variant-numeric:lining-nums_tabular-nums] ${urgent ? 'text-error-strong' : 'text-ink'}`}>{value}</dd>
      {line && <dd className="font-serif text-xs font-light italic text-ink-tertiary">{line}</dd>}
    </div>
  )
}

function CaseRow({ row: r, now, taking, onTake }: { row: QueueRow; now: number; taking: boolean; onTake: () => void }) {
  const due = dueLabel(r.dueAt, now)
  return (
    <li className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
      <Link to={caseHref(r.caseId)} className="group flex min-w-0 items-center gap-3 rounded-[10px] outline-offset-4">
        <KindIcon kind={r.kind} />
        <span className="min-w-0">
          <span className="block truncate font-sans text-[15px] font-medium text-ink group-hover:underline">{kindLabel(r.kind)}</span>
          <span className="block truncate text-[13.5px] text-ink-secondary">
            {subjectLine(r.subject)}
            {r.diditNotDeleted ? ' · Didit no confirmó el borrado' : r.bounced ? ' · Correo rebotado' : r.waiting ? ' · Esperando un documento' : ''}
          </span>
        </span>
      </Link>
      <span className="ml-12 flex items-center gap-2.5 sm:ml-0 sm:justify-end">
        <DuePill tone={due.tone}>{due.text}</DuePill>
        <span className="inline-flex sm:w-[84px] sm:justify-end">
          {r.holder ? (
            <HolderMark email={r.holder.email} mine={r.holder.mine} />
          ) : (
            <Button variant="outline" size="sm" className="h-9! px-3.5! text-xs!" isLoading={taking} onClick={onTake} aria-label={`Tomar: ${kindLabel(r.kind)}, ${subjectLine(r.subject)}`}>
              Tomar
            </Button>
          )}
        </span>
      </span>
    </li>
  )
}

function QueueLine({ area, state, active }: { area: QueueArea; state: AreaState | undefined; active: boolean }) {
  const info = QUEUE_INFO[area]
  const count = state?.status === 'ok' ? String(state.rows.length) : state?.status === 'error' ? '!' : '—'
  const denied = state?.status === 'denied'
  const to = area === 'reclamos' ? '/app/reclamos' : active ? '/app/equipo-oqupa' : `/app/equipo-oqupa?cola=${area}`
  return (
    <li>
      <Link
        to={to}
        aria-current={active ? 'true' : undefined}
        className={`-mx-2 flex min-h-14 items-center gap-3 rounded-[10px] px-2 py-2 hover:bg-cream-strong ${active ? 'bg-green-soft' : ''}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-sans text-[15px] font-medium text-ink">{info.title}</span>
          <span className="block text-[13px] text-ink-secondary">{denied ? 'Sin acceso: el servidor no lo confirmó' : info.promise}</span>
        </span>
        <span className={`font-serif text-xl [font-variant-numeric:lining-nums_tabular-nums] ${state?.status === 'error' ? 'text-error-strong' : 'text-ink'}`} aria-label={state?.status === 'error' ? 'No cargó' : undefined}>{count}</span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-tertiary" />
      </Link>
    </li>
  )
}

