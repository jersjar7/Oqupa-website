import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EyeOff, Info, Pencil } from 'lucide-react'
import { Button, TextField } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel, subjectLine } from '../opsWords'
import { takeResult } from '../takeWords'
import { useOpsQueues, type QueueRow } from '../useOpsQueues'
import { DuePill, EmptyQueue, HolderMark, NoAccess, Panel, ServerError, SignInAgain, ToolsOff } from '../components/QueueStates'
import { AuditNote, KindIcon, TeamHomeTabs } from '../components/TeamHomeBits'
import { whenLabel } from '../ruc/rucWords'
import { caseIdFromListing, reasonLabel, reportCaseHref, tabOf, type ReportTab } from '../reports/reportWords'

/**
 * PUB-35 — Reportes y retiros · la cola (concept M8, w-ops-reports). The open
 * cases of the Moderar area, soonest due first: one row per listing however
 * many reports it has, described by the server (report-cases queueDetails) —
 * the listing in words, the reports counted and their main reason, never who
 * reported. Owner takedowns («Es mi propiedad», 3 business days) wait in their
 * own tab; a case reported again after a decision is in Reabiertos. Only
 * listOpsQueue is called, which checks the area and logs the opening.
 */
export default function ReportQueuePage() {
  return (
    <ToastProvider>
      <ReportQueue />
    </ToastProvider>
  )
}

const AREAS = ['moderation'] as const

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

const EMPTY: Record<ReportTab, string> = {
  review: 'Lo nuevo aparece aquí solo.',
  owner: 'Ningún dueño pidió retirar una publicación.',
  reopened: 'Ningún caso volvió a abrirse.',
}

function ReportQueue() {
  useSetPageMeta({ title: 'Reportes y retiros', subtitle: 'Reportes: 2 días hábiles. Retiros por el dueño: 3.' })
  const now = useNow()
  const toast = useToast()
  const { states, reload } = useOpsQueues(AREAS)
  const [tab, setTab] = useState<ReportTab>('review')
  const [taking, setTaking] = useState<string | null>(null)
  const st = states.moderation ?? { status: 'loading' as const }

  const take = async (row: QueueRow) => {
    setTaking(row.caseId)
    try {
      const said = takeResult(await opsApi.take(row.caseId))
      toast.show({ kind: said.kind, message: said.message })
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos tomar el caso.' })
    } finally {
      setTaking(null)
      void reload('moderation')
    }
  }

  if (st.status === 'denied') return <Page><Panel><NoAccess /></Panel></Page>
  if (st.status === 'off') return <Page><Panel><ToolsOff /></Panel></Page>
  if (st.status === 'signin') return <Page><Panel><SignInAgain /></Panel></Page>
  if (st.status === 'error') return <Page><Panel><ServerError onRetry={() => void reload()} /></Panel></Page>

  const all: QueueRow[] = st.status === 'ok'
    ? st.rows.filter((r) => r.kind === 'report' || r.kind === 'takedown').map((r) => ({ ...r, area: 'moderation' as const }))
    : []
  const by: Record<ReportTab, QueueRow[]> = { review: [], owner: [], reopened: [] }
  for (const r of all) by[tabOf(r)].push(r)
  const rows = by[tab]
  const loading = st.status === 'loading'
  const count = (t: ReportTab) => (loading ? '—' : by[t].length)

  return (
    <Page>
      <div role="tablist" aria-label="Reportes y retiros" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        <TabButton on={tab === 'review'} onClick={() => setTab('review')}>Por revisar · {count('review')}</TabButton>
        <TabButton on={tab === 'owner'} onClick={() => setTab('owner')}>Esperando al que publicó · {count('owner')}</TabButton>
        <TabButton on={tab === 'reopened'} onClick={() => setTab('reopened')}>Reabiertos · {count('reopened')}</TabButton>
      </div>

      <Panel className="p-0! sm:p-0!">
        {loading ? (
          <ul aria-hidden="true" className="divide-y divide-border px-5">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex items-center gap-3 py-4">
                <span className="h-9 w-9 rounded-full bg-surface-strong" />
                <span className="h-4 flex-1 rounded bg-surface-muted" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <EmptyQueue line={EMPTY[tab]} />
        ) : (
          <>
            {/* Computer: one table, as the concept draws it. */}
            <table className="hidden w-full table-fixed text-left lg:table">
              <caption className="sr-only">Reportes y retiros, el que vence primero arriba</caption>
              <thead>
                <tr className="border-b border-border">
                  {['Tipo', 'Publicación', 'Motivo', 'Vence', ''].map((h, i) => (
                    <th key={i} scope="col" className={`px-3 py-3 font-sans text-[12px] font-medium uppercase tracking-[0.6px] text-ink-secondary first:pl-5 last:pr-5 ${COL[i]}`}>{h || <span className="sr-only">Quién lo tiene</span>}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => <TableRow key={r.caseId} row={r} now={now} taking={taking === r.caseId} onTake={() => void take(r)} />)}
              </tbody>
            </table>
            {/* Phone and tablet: one card per case. */}
            <ul className="divide-y divide-border lg:hidden">
              {rows.map((r) => <CardRow key={r.caseId} row={r} now={now} taking={taking === r.caseId} onTake={() => void take(r)} />)}
            </ul>
          </>
        )}
        {st.status === 'ok' && st.truncated && (
          <p className="border-t border-border px-5 py-3 text-sm text-ink-secondary">Se muestran los 200 que vencen primero.</p>
        )}
      </Panel>

      <div className="mt-4 grid items-start gap-3 md:grid-cols-2">
        <p className="flex gap-2.5 rounded-[14px] bg-green-soft px-4 py-3 text-[14px] leading-5 text-ink">
          <Info aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-green-d" strokeWidth={2.2} />
          <span>Quien reporta nunca se nombra. Los reportes no son votos: ninguna cantidad retira una publicación; solo una persona del equipo decide.</span>
        </p>
        <OpenByListing />
      </div>

      <AuditNote />
    </Page>
  )
}

/** A closed case is not in the queue: open it by the listing, to bring a removed one back. */
function OpenByListing() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const go = (e: React.FormEvent) => {
    e.preventDefault()
    const id = caseIdFromListing(text)
    if (!id) { setBad(true); return }
    navigate(reportCaseHref(id))
  }
  return (
    <form onSubmit={go} className="flex flex-col gap-2 rounded-[14px] bg-white px-4 py-3 inset-ring-1 inset-ring-border">
      <p className="text-[14px] leading-5 text-ink">
        <strong className="font-medium">¿Respondió a un correo de retiro?</strong> Abre su caso para revisarlo de nuevo.
      </p>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label="Código o enlace de la publicación"
            value={text}
            onChange={(e) => { setText(e.target.value); setBad(false) }}
            placeholder="oqupa.com/property/…"
            error={bad ? 'Pega el enlace de la publicación o su código.' : undefined}
          />
        </div>
        <Button type="submit" variant="outline" size="sm" className="mb-0.5 shrink-0">Abrir</Button>
      </div>
    </form>
  )
}

// Column widths of the computer table.
const COL = ['w-[190px]', '', 'w-[26%]', 'w-[170px]', 'w-[92px]']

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
      className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 font-sans text-sm font-medium transition-colors [font-variant-numeric:lining-nums_tabular-nums] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
        on ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-cream-strong'
      }`}
    >
      {children}
    </button>
  )
}

const nameOf = (r: QueueRow) => r.report?.label || subjectLine(r.subject)

/** «Reporte · 3» red-tinted; «Retiro por el dueño» yellow (concept OP_KIND). */
function KindBadge({ row }: { row: QueueRow }) {
  const owner = row.kind === 'takedown'
  const text = owner ? 'Retiro por el dueño' : row.report ? `Reporte · ${row.report.more ? `${row.report.total}+` : row.report.total}` : 'Reporte'
  return (
    <span className={`inline-flex h-7 items-center whitespace-nowrap rounded-full px-2.5 font-sans text-[13px] font-medium uppercase tracking-[0.3px] ${owner ? 'bg-yellow-soft text-ink' : 'bg-red-soft text-error-strong'}`}>
      {text}
    </span>
  )
}

function Reason({ row, now }: { row: QueueRow; now: number }) {
  const reasons = row.report?.reasons ?? []
  const more = reasons.length - 1
  return (
    <span className="block text-[14px] leading-5 text-ink">
      {reasons.length > 0 ? reasonLabel(reasons[0]) : '—'}
      {more > 0 && <span className="text-ink-secondary"> y {more} más</span>}
      <span className="block text-[13px] text-ink-secondary">Llegó {whenLabel(row.openedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}</span>
    </span>
  )
}

function Held({ row }: { row: QueueRow }) {
  if (row.report?.rereview) {
    return (
      <span className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-secondary">
        <Pencil aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />Corregida: revisar de nuevo
      </span>
    )
  }
  if (!row.report?.held) return null
  return (
    <span className="mt-0.5 inline-flex items-center gap-1 text-[13px] text-ink-secondary">
      <EyeOff aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />Ya no se muestra
    </span>
  )
}

function Due({ row, now }: { row: QueueRow; now: number }) {
  const d = dueLabel(row.dueAt, now)
  return <DuePill tone={d.tone}>{d.text}</DuePill>
}

function Holder({ row, taking, onTake }: { row: QueueRow; taking: boolean; onTake: () => void }) {
  return row.holder ? (
    <HolderMark email={row.holder.email} mine={row.holder.mine} />
  ) : (
    <Button variant="outline" size="sm" className="h-9! px-3.5! text-xs!" isLoading={taking} onClick={onTake} aria-label={`Tomar: ${nameOf(row)}`}>
      Tomar
    </Button>
  )
}

function Listing({ row }: { row: QueueRow }) {
  return (
    <Link to={reportCaseHref(row.caseId)} className="group flex min-w-0 items-center gap-2.5 rounded-[10px] outline-offset-4">
      <KindIcon kind={row.kind} />
      <span className="min-w-0">
        <span className="line-clamp-2 block font-sans text-[15px] font-medium leading-5 text-ink [overflow-wrap:anywhere] group-hover:underline">{nameOf(row)}</span>
        {row.report?.exists === false
          ? <span className="block text-[13px] text-ink-secondary">Quien la publicó la borró</span>
          : row.report?.price && <span className="block text-[13px] text-ink-secondary [font-variant-numeric:lining-nums_tabular-nums]">{row.report.price}</span>}
        <Held row={row} />
      </span>
    </Link>
  )
}

function TableRow({ row: r, now, taking, onTake }: { row: QueueRow; now: number; taking: boolean; onTake: () => void }) {
  return (
    <tr className="align-middle hover:bg-cream/60">
      <td className="py-3 pr-3 pl-5"><KindBadge row={r} /></td>
      <td className="px-3 py-3"><Listing row={r} /></td>
      <td className="px-3 py-3"><Reason row={r} now={now} /></td>
      <td className="px-3 py-3"><Due row={r} now={now} /></td>
      <td className="py-3 pr-5 pl-3 text-right"><Holder row={r} taking={taking} onTake={onTake} /></td>
    </tr>
  )
}

function CardRow({ row: r, now, taking, onTake }: { row: QueueRow; now: number; taking: boolean; onTake: () => void }) {
  return (
    <li className="flex flex-col gap-2.5 px-4 py-4 sm:px-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1"><Listing row={r} /></div>
        <Holder row={r} taking={taking} onTake={onTake} />
      </div>
      <div className="ml-[46px]"><Reason row={r} now={now} /></div>
      <div className="ml-[46px] flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <KindBadge row={r} />
        <Due row={r} now={now} />
      </div>
    </li>
  )
}
