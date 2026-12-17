import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Info } from 'lucide-react'
import { Avatar, Button } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel, subjectLine } from '../opsWords'
import { takeResult } from '../takeWords'
import { useOpsQueues, type QueueRow } from '../useOpsQueues'
import { DuePill, EmptyQueue, HolderMark, NoAccess, Panel, ServerError, SignInAgain, ToolsOff } from '../components/QueueStates'
import { AuditNote, TeamHomeTabs } from '../components/TeamHomeBits'
import { whenLabel } from '../ruc/rucWords'
import { caseHref, DATA_TYPES, dataTypeOf, daysLeftLine, TYPE_WORDS, type DataType } from '../datos/datosWords'

/**
 * PUB-36 — Pedidos de datos · la cola (Privacidad). The requests of people who
 * ask to see, correct or delete their data (Ley 29733), soonest due first,
 * each with the business days the law still gives. Only listOpsQueue is
 * called, which checks the area and logs the opening. A request is opened on
 * its own page; the queue never shows her email, phone or what she wrote.
 */
export default function DatosQueuePage() {
  return (
    <ToastProvider>
      <DatosQueue />
    </ToastProvider>
  )
}

const AREAS = ['privacy'] as const
type Tab = 'all' | DataType

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

function DatosQueue() {
  useSetPageMeta({ title: 'Pedidos de datos', subtitle: 'Quien pide ver, corregir o eliminar sus datos. La ley da 20 días hábiles para la copia y 10 para lo demás.' })
  const now = useNow()
  const toast = useToast()
  const { states, reload } = useOpsQueues(AREAS)
  const [tab, setTab] = useState<Tab>('all')
  const [taking, setTaking] = useState<string | null>(null)
  const st = states.privacy ?? { status: 'loading' as const }

  const take = async (row: QueueRow) => {
    setTaking(row.caseId)
    try {
      const said = takeResult(await opsApi.take(row.caseId))
      toast.show({ kind: said.kind, message: said.message })
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos tomar el caso.' })
    } finally {
      setTaking(null)
      void reload('privacy')
    }
  }

  if (st.status === 'denied') return <Page><Panel><NoAccess /></Panel></Page>
  if (st.status === 'off') return <Page><Panel><ToolsOff /></Panel></Page>
  if (st.status === 'signin') return <Page><Panel><SignInAgain /></Panel></Page>
  if (st.status === 'error') return <Page><Panel><ServerError onRetry={() => void reload()} /></Panel></Page>

  const all: QueueRow[] = st.status === 'ok'
    ? st.rows.filter((r) => dataTypeOf(r.caseId) !== null).map((r) => ({ ...r, area: 'privacy' as const }))
    : []
  const count = (t: DataType) => all.filter((r) => dataTypeOf(r.caseId) === t).length
  const rows = tab === 'all' ? all : all.filter((r) => dataTypeOf(r.caseId) === tab)
  const loading = st.status === 'loading'
  const n = (v: number) => (loading ? '—' : v)

  return (
    <Page>
      <div role="tablist" aria-label="Tipos de pedido" className="mb-4 flex flex-wrap gap-2">
        <TabButton on={tab === 'all'} onClick={() => setTab('all')}>Todos · {n(all.length)}</TabButton>
        {DATA_TYPES.map((t) => (
          <TabButton key={t} on={tab === t} onClick={() => setTab(t)}>{TYPE_WORDS[t].short} · {n(count(t))}</TabButton>
        ))}
      </div>

      <Panel className="p-0! sm:p-0!">
        {loading ? (
          <ul aria-hidden="true" className="divide-y divide-border px-5">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex items-center gap-3 py-4">
                <span className="h-9 w-9 rounded-[10px] bg-surface-strong" />
                <span className="h-4 flex-1 rounded bg-surface-muted" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <EmptyQueue line="Cuando alguien pida sus datos, aparece aquí solo." />
        ) : (
          <>
            <table className="hidden w-full table-fixed text-left lg:table">
              <caption className="sr-only">Pedidos de datos, el que vence primero arriba</caption>
              <thead>
                <tr className="border-b border-border">
                  {['Persona', 'Pide', 'Llegó', 'Plazo de ley', 'Vence', ''].map((h, i) => (
                    <th key={i} scope="col" className={`px-3 py-3 font-sans text-[12px] font-medium uppercase tracking-[0.6px] text-ink-secondary first:pl-5 last:pr-5 ${COL[i]}`}>{h || <span className="sr-only">Quién lo tiene</span>}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => <TableRow key={r.caseId} row={r} now={now} taking={taking === r.caseId} onTake={() => void take(r)} />)}
              </tbody>
            </table>
            <ul className="divide-y divide-border lg:hidden">
              {rows.map((r) => <CardRow key={r.caseId} row={r} now={now} taking={taking === r.caseId} onTake={() => void take(r)} />)}
            </ul>
          </>
        )}
        {st.status === 'ok' && st.truncated && (
          <p className="border-t border-border px-5 py-3 text-sm text-ink-secondary">Se muestran los 200 que vencen primero.</p>
        )}
      </Panel>

      <p className="mt-4 flex gap-2.5 rounded-[14px] bg-green-soft px-4 py-3 text-[14px] leading-5 text-ink">
        <span className="mt-0.5 shrink-0 text-green-d"><Info aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} /></span>
        <span>Los días hábiles cuentan sin feriados de Perú. Nadie decide su propio pedido. De cada persona ves solo su código aquí y su nombre dentro del pedido, nunca su correo ni su teléfono.</span>
      </p>

      <AuditNote />
    </Page>
  )
}

const COL = ['', 'w-[22%]', 'w-[120px]', 'w-[210px]', 'w-[164px]', 'w-[116px]']

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TeamHomeTabs />
      {children}
    </div>
  )
}

function TabButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={`inline-flex min-h-10 items-center rounded-full px-4 font-sans text-sm font-medium transition-colors [font-variant-numeric:lining-nums_tabular-nums] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
        on ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-cream-strong'
      }`}
    >
      {children}
    </button>
  )
}

const typeOf = (r: QueueRow) => TYPE_WORDS[dataTypeOf(r.caseId) ?? 'access']
const nameOf = (r: QueueRow) => subjectLine(r.subject)

function Due({ row, now }: { row: QueueRow; now: number }) {
  const d = dueLabel(row.dueAt, now)
  return <DuePill tone={d.tone}>{d.text}</DuePill>
}

function Holder({ row, taking, onTake }: { row: QueueRow; taking: boolean; onTake: () => void }) {
  return row.holder ? (
    <HolderMark email={row.holder.email} mine={row.holder.mine} />
  ) : (
    <Button variant="outline" size="sm" className="h-9! px-3.5! text-xs!" isLoading={taking} onClick={onTake} aria-label={`Tomar: ${typeOf(row).short} · ${nameOf(row)}`}>
      Tomar
    </Button>
  )
}

function TableRow({ row: r, now, taking, onTake }: { row: QueueRow; now: number; taking: boolean; onTake: () => void }) {
  return (
    <tr className="align-middle hover:bg-cream/60">
      <td className="py-3 pr-3 pl-5">
        <Link to={caseHref(r.caseId)} className="group flex min-w-0 items-center gap-2.5 rounded-[10px] outline-offset-4">
          <Avatar name={nameOf(r)} size={34} square />
          <span className="block truncate font-sans text-[15px] font-medium text-ink group-hover:underline">{nameOf(r)}</span>
        </Link>
      </td>
      <td className="px-3 py-3 text-[14px] text-ink">{typeOf(r).title}</td>
      <td className="px-3 py-3 text-[14px] text-ink-secondary">{whenLabel(r.openedAt, now)}</td>
      <td className="px-3 py-3 text-[14px] text-ink">{daysLeftLine(r.businessDaysLeft)}</td>
      <td className="px-3 py-3"><Due row={r} now={now} /></td>
      <td className="py-3 pr-5 pl-3 text-right"><Holder row={r} taking={taking} onTake={onTake} /></td>
    </tr>
  )
}

function CardRow({ row: r, now, taking, onTake }: { row: QueueRow; now: number; taking: boolean; onTake: () => void }) {
  return (
    <li className="flex flex-col gap-2.5 px-4 py-4 sm:px-5">
      <div className="flex items-center gap-3">
        <Link to={caseHref(r.caseId)} className="group flex min-w-0 flex-1 items-center gap-3 rounded-[10px] outline-offset-4">
          <Avatar name={nameOf(r)} size={38} square />
          <span className="min-w-0">
            <span className="block truncate font-sans text-[15px] font-medium text-ink group-hover:underline">{typeOf(r).title}</span>
            <span className="block truncate text-[13.5px] text-ink-secondary">{nameOf(r)}</span>
          </span>
        </Link>
        <Holder row={r} taking={taking} onTake={onTake} />
      </div>
      <div className="ml-[50px] flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Due row={r} now={now} />
        <span className="text-[13px] text-ink-secondary">{daysLeftLine(r.businessDaysLeft)} · llegó {whenLabel(r.openedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}</span>
      </div>
    </li>
  )
}
