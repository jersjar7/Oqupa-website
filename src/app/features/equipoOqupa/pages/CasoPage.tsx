import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BackLink, Button } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { OpsError, opsApi, type OpsRow } from '../opsApi'
import { areaLabel, areaOfCaseId, decisionHref, dueLabel, kindLabel, subjectLine } from '../opsWords'
import { takeResult } from '../takeWords'
import { stateOfError, type AreaState } from '../useOpsQueues'
import {
  DiditNotDeleted, DuePill, EmailBounced, EmptyQueue, HeldByOther, NoAccess, Panel, ServerError, SignInAgain, SomeoneWasFirst, ToolsOff,
} from '../components/QueueStates'
import { AuditNote, KindIcon } from '../components/TeamHomeBits'

/**
 * PUB-28 — one case, opened from Hoy or by its address
 * (/app/equipo-oqupa/caso/:caseId). There is no client gate on purpose: the
 * page always asks the server, which checks the case's area against its own
 * list, returns nothing to anyone else and logs the try (spec 17 §6–7). An
 * address that names no queue is asked about too, so probing is logged.
 *
 * Shows who holds the case and lets the person TOMAR it, take it over from
 * someone else (read-only until then; the previous holder is told) or give it
 * back. Each queue's decisions are its own screen (TEAM-02 … TEAM-07).
 */
export default function CasoPage() {
  return (
    <ToastProvider>
      <Caso />
    </ToastProvider>
  )
}

function Caso() {
  const { caseId = '' } = useParams()
  const area = areaOfCaseId(caseId)
  const kind = caseId.slice(0, Math.max(0, caseId.indexOf('_')))
  useSetPageMeta({ title: area ? kindLabel(kind) : 'Caso' })
  const toast = useToast()
  const [state, setState] = useState<AreaState>({ status: 'loading' })
  const [row, setRow] = useState<OpsRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [first, setFirst] = useState<string | null>(null)

  // The address shown now: an answer for an earlier address is dropped.
  const current = useRef(caseId)
  current.current = caseId

  const load = useCallback(async () => {
    setState((s) => (s.status === 'ok' ? s : { status: 'loading' }))
    try {
      // Names the case, so the server logs which one was tried. An address of
      // no known kind still goes to the server, which refuses and logs it.
      const out = await opsApi.list(area ?? 'unknown', caseId)
      if (current.current !== caseId) return
      setRow((out.cases ?? []).find((c) => c.caseId === caseId) ?? null)
      setState({ status: 'ok', rows: out.cases ?? [], truncated: out.truncated === true })
    } catch (err) {
      if (current.current !== caseId) return
      setRow(null)
      setState(stateOfError(err))
    }
  }, [area, caseId])

  useEffect(() => {
    setFirst(null)
    setRow(null)
    setState({ status: 'loading' })
    void load()
  }, [load])

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos completar el pedido.' })
    } finally {
      setBusy(false)
      await load()
    }
  }

  const take = (takeOver: boolean) => act(async () => {
    if (!row) return
    const out = await opsApi.take(row.caseId, takeOver ? { takeOver: true, version: row.version } : {})
    const said = takeResult(out)
    setFirst(said.first ?? null)
    if (!said.first) toast.show({ kind: said.kind, message: said.message })
  })

  const release = () => act(async () => {
    if (!row) return
    const out = await opsApi.release(row.caseId)
    setFirst(null)
    toast.show(out.status === 'released'
      ? { kind: 'done', message: 'Devolviste el caso a la cola.' }
      : { kind: 'error', message: out.status === 'closed' ? 'Este caso ya se cerró.' : 'Ya no tienes este caso.' })
  })

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <BackLink to="/app/equipo-oqupa">Hoy</BackLink>
      <div className="mt-4">
        {state.status === 'loading' ? (
          <Panel aria-busy="true"><div className="h-40 animate-pulse rounded-[10px] bg-surface-muted" /></Panel>
        ) : state.status === 'denied' ? (
          <Panel><NoAccess /></Panel>
        ) : state.status === 'signin' ? (
          <Panel><SignInAgain /></Panel>
        ) : state.status === 'off' ? (
          <Panel><ToolsOff /></Panel>
        ) : state.status === 'error' ? (
          <Panel><ServerError onRetry={() => void load()} /></Panel>
        ) : !row ? (
          <Panel><EmptyQueue line="Este caso ya no está abierto: se cerró o no existe." /></Panel>
        ) : (
          <CaseCard row={row} areaName={area ? areaLabel(area) : ''} busy={busy} first={first}
            onTake={() => void take(false)} onTakeOver={() => void take(true)} onRelease={() => void release()} />
        )}
      </div>
      <AuditNote />
    </div>
  )
}

function CaseCard({ row: r, areaName, busy, first, onTake, onTakeOver, onRelease }: {
  row: OpsRow; areaName: string; busy: boolean; first: string | null
  onTake: () => void; onTakeOver: () => void; onRelease: () => void
}) {
  const now = Date.now()
  const due = dueLabel(r.dueAt, now)
  const overdue = typeof r.dueAt === 'number' && r.dueAt < now
  const href = decisionHref(r)
  const days = r.businessDaysLeft
  return (
    <Panel>
      <div className="flex items-start gap-3">
        <KindIcon kind={r.kind} />
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{kindLabel(r.kind)}</h2>
          <p className="mt-0.5 break-all text-[14.5px] text-ink-secondary">{subjectLine(r.subject)}</p>
        </div>
      </div>

      <dl className="mt-5 grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Vence</dt>
          <dd className="mt-1.5"><DuePill tone={due.tone}>{due.text}</DuePill></dd>
        </div>
        <div>
          <dt className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Días hábiles</dt>
          <dd className="mt-1.5 text-[15px] text-ink">
            {overdue ? (typeof days === 'number' && days < 0 ? `Vencido hace ${-days}` : 'Vencido') : typeof days !== 'number' ? '—' : days <= 0 ? 'Vence hoy' : days === 1 ? 'Queda 1' : `Quedan ${days}`}
          </dd>
        </div>
        <div>
          <dt className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Área</dt>
          <dd className="mt-1.5 text-[15px] text-ink">{areaName}</dd>
        </div>
      </dl>

      <div className="mt-5 flex flex-col gap-3">
        {r.diditNotDeleted && <DiditNotDeleted />}
        {r.bounced && <EmailBounced name={r.bounced.name} />}
        {first && <SomeoneWasFirst email={first} />}

        {r.holder?.mine ? (
          <div className="flex flex-col gap-3 rounded-[14px] bg-green-soft px-4 py-3 sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1 text-[14.5px] text-ink"><strong className="font-medium">Lo tienes tú.</strong> Nadie más lo decide mientras lo tengas.</span>
            <span className="flex flex-wrap gap-2">
              {href && <Link to={href} className="inline-flex h-[46px] items-center rounded-full bg-secondary px-[18px] font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-green-d">Abrir para decidir</Link>}
              <Button variant="outline" size="sm" isLoading={busy} onClick={onRelease}>Devolver</Button>
            </span>
          </div>
        ) : r.holder ? (
          <HeldByOther email={r.holder.email} taking={busy} onTakeOver={onTakeOver} />
        ) : (
          <div className="flex flex-col gap-3 rounded-[14px] bg-surface-muted px-4 py-3 sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1 text-[14.5px] text-ink"><strong className="font-medium">Nadie lo tiene.</strong> Al tomarlo, tus iniciales aparecen en la fila.</span>
            <Button variant="main" size="sm" className="self-start sm:self-auto" isLoading={busy} onClick={onTake}>Tomar</Button>
          </div>
        )}
      </div>
    </Panel>
  )
}
