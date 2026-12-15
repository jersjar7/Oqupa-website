import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CircleCheck, CircleHelp, Info, ShieldCheck, Smartphone } from 'lucide-react'
import { Avatar, Button } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { OpsError, opsApi } from '../opsApi'
import { dueLabel, subjectLine } from '../opsWords'
import { takeResult } from '../takeWords'
import { useOpsQueues, type QueueRow } from '../useOpsQueues'
import { DuePill, EmptyQueue, HolderMark, NoAccess, Panel, ServerError, SignInAgain, ToolsOff } from '../components/QueueStates'
import { AuditNote, TeamHomeTabs } from '../components/TeamHomeBits'
import { padronCell, rucCaseHref, WAITING_LINE, whenLabel, type PadronTone } from '../ruc/rucWords'

/**
 * PUB-29 — Verificar RUC · la cola (concept M2, w-ops-ruc). The RUC cases of
 * the Verificar area, soonest due first, each pre-checked by machine on the
 * server before anyone opens it: who asks (her phone a verified Peruvian
 * line, the identity RESULT only) and SUNAT's padrón — a RUC that is not
 * ACTIVO and HABIDO is red, since only those can be verified. Only
 * listOpsQueue is called, which checks the area and logs the opening.
 */
export default function RucQueuePage() {
  return (
    <ToastProvider>
      <RucQueue />
    </ToastProvider>
  )
}

const AREAS = ['verification'] as const
type Tab = 'review' | 'waiting'

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

function RucQueue() {
  useSetPageMeta({ title: 'Verificar RUC', subtitle: 'Quien pide administrar una inmobiliaria debe figurar como representante legal en SUNAT. Respondemos en 1 día hábil.' })
  const now = useNow()
  const toast = useToast()
  const { states, reload } = useOpsQueues(AREAS)
  const [tab, setTab] = useState<Tab>('review')
  const [taking, setTaking] = useState<string | null>(null)
  const st = states.verification ?? { status: 'loading' as const }

  const take = async (row: QueueRow) => {
    setTaking(row.caseId)
    try {
      const said = takeResult(await opsApi.take(row.caseId))
      toast.show({ kind: said.kind, message: said.message })
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos tomar el caso.' })
    } finally {
      setTaking(null)
      void reload('verification')
    }
  }

  if (st.status === 'denied') return <Page><Panel><NoAccess /></Panel></Page>
  if (st.status === 'off') return <Page><Panel><ToolsOff /></Panel></Page>
  if (st.status === 'signin') return <Page><Panel><SignInAgain /></Panel></Page>
  if (st.status === 'error') return <Page><Panel><ServerError onRetry={() => void reload()} /></Panel></Page>

  const all: QueueRow[] = st.status === 'ok'
    ? st.rows.filter((r) => r.kind === 'ruc.check').map((r) => ({ ...r, area: 'verification' as const }))
    : []
  const waiting = all.filter((r) => r.waiting)
  const review = all.filter((r) => !r.waiting)
  const rows = tab === 'waiting' ? waiting : review
  const loading = st.status === 'loading'

  return (
    <Page>
      <div role="tablist" aria-label="Casos de RUC" className="mb-4 flex flex-wrap gap-2">
        <TabButton on={tab === 'review'} onClick={() => setTab('review')}>Por revisar · {loading ? '—' : review.length}</TabButton>
        <TabButton on={tab === 'waiting'} onClick={() => setTab('waiting')}>Esperando un documento · {loading ? '—' : waiting.length}</TabButton>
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
          <EmptyQueue line={tab === 'waiting' ? 'Ningún caso espera un documento.' : 'Lo nuevo aparece aquí solo.'} />
        ) : (
          <>
            {/* Computer: one table, as the concept draws it. */}
            <table className="hidden w-full table-fixed text-left lg:table">
              <caption className="sr-only">Casos de RUC, el que vence primero arriba</caption>
              <thead>
                <tr className="border-b border-border">
                  {['Inmobiliaria · RUC', 'Pide', 'Identidad', 'En SUNAT', 'Llegó', 'Vence', ''].map((h, i) => (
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

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Note icon={<Info aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} />}>
          Estado y condición vienen del padrón de SUNAT del día en que se creó la inmobiliaria. Los representantes legales no están en el padrón: se leen a mano en Consulta RUC.
        </Note>
        <Note icon={<ShieldCheck aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} />}>
          Solo verificamos un RUC activo y habido. Si no lo es, se rechaza con ese motivo, y puede pedirlo otra vez cuando SUNAT lo actualice.
        </Note>
      </div>

      <AuditNote />
    </Page>
  )
}

// Column widths of the computer table.
const COL = ['', 'w-[14%]', 'w-[156px]', 'w-[168px]', 'w-[86px]', 'w-[164px]', 'w-[92px]']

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

function Note({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex gap-2.5 rounded-[14px] bg-green-soft px-4 py-3 text-[14px] leading-5 text-ink">
      <span className="mt-0.5 shrink-0 text-green-d">{icon}</span>
      <span>{children}</span>
    </p>
  )
}

const TONE: Record<PadronTone, string> = {
  ok: 'text-green-d',
  bad: 'text-error-strong font-medium',
  unchecked: 'text-ink rounded-[8px] bg-yellow-soft px-2 py-0.5',
}

/** «Activo · Habido» green, «Activo · No habido» red, «Sin padrón» yellow-marked. */
export function SunatCell({ row }: { row: QueueRow }) {
  if (!row.ruc) return <span className="text-ink-tertiary">—</span>
  const c = padronCell(row.ruc)
  const Icon = c.tone === 'ok' ? CircleCheck : c.tone === 'bad' ? AlertTriangle : CircleHelp
  return (
    <span className={`inline-flex items-start gap-1.5 text-[14px] leading-5 ${c.tone === 'unchecked' ? '' : 'whitespace-nowrap'} ${TONE[c.tone]}`}>
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.4} />
      <span>{c.text}</span>
    </span>
  )
}

/** The identity result only: whether her phone is a verified Peruvian line. */
function IdentityCell({ row }: { row: QueueRow }) {
  if (!row.ruc) return <span className="text-ink-tertiary">—</span>
  return row.ruc.phonePeru ? (
    <span title="Celular de Perú verificado en Oqupa" className="inline-flex items-center gap-1.5 whitespace-nowrap text-[14px] text-green-d"><Smartphone aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.4} />Celular verificado</span>
  ) : (
    <span title="Sin celular de Perú verificado" className="inline-flex items-center gap-1.5 whitespace-nowrap text-[14px] text-ink-secondary"><Smartphone aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.4} />Sin verificar</span>
  )
}

const nameOf = (r: QueueRow) => r.ruc?.name || subjectLine(r.subject)

function Due({ row, now }: { row: QueueRow; now: number }) {
  if (row.waiting) return <span className="text-[13.5px] leading-5 text-ink-secondary">{WAITING_LINE}</span>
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

function TableRow({ row: r, now, taking, onTake }: { row: QueueRow; now: number; taking: boolean; onTake: () => void }) {
  const name = nameOf(r)
  return (
    <tr className="align-middle hover:bg-cream/60">
      <td className="py-3 pr-3 pl-5">
        <Link to={rucCaseHref(r.caseId)} className="group flex min-w-0 items-center gap-2.5 rounded-[10px] outline-offset-4">
          <Avatar name={name} size={34} square />
          <span className="min-w-0">
            <span className="block truncate font-sans text-[15px] font-medium text-ink group-hover:underline">{name}</span>
            <span className="block text-[13px] text-ink-secondary [font-variant-numeric:lining-nums_tabular-nums]">{r.ruc?.ruc ?? '—'}</span>
          </span>
        </Link>
      </td>
      <td className="truncate px-3 py-3 text-[14px] text-ink">{r.ruc?.requester ?? '—'}</td>
      <td className="px-3 py-3"><IdentityCell row={r} /></td>
      <td className="px-3 py-3"><SunatCell row={r} /></td>
      <td className="px-3 py-3 text-[14px] text-ink-secondary">{whenLabel(r.openedAt, now)}</td>
      <td className="px-3 py-3"><Due row={r} now={now} /></td>
      <td className="py-3 pr-5 pl-3 text-right"><Holder row={r} taking={taking} onTake={onTake} /></td>
    </tr>
  )
}

function CardRow({ row: r, now, taking, onTake }: { row: QueueRow; now: number; taking: boolean; onTake: () => void }) {
  const name = nameOf(r)
  return (
    <li className="flex flex-col gap-2.5 px-4 py-4 sm:px-5">
      <div className="flex items-center gap-3">
        <Link to={rucCaseHref(r.caseId)} className="group flex min-w-0 flex-1 items-center gap-3 rounded-[10px] outline-offset-4">
          <Avatar name={name} size={38} square />
          <span className="min-w-0">
            <span className="block truncate font-sans text-[15px] font-medium text-ink group-hover:underline">{name}</span>
            <span className="block truncate text-[13.5px] text-ink-secondary [font-variant-numeric:lining-nums_tabular-nums]">
              {r.ruc?.ruc ? `RUC ${r.ruc.ruc}` : subjectLine(r.subject)}{r.ruc?.requester ? ` · ${r.ruc.requester}` : ''}
            </span>
          </span>
        </Link>
        <Holder row={r} taking={taking} onTake={onTake} />
      </div>
      <div className="ml-[50px] flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <SunatCell row={r} />
        <IdentityCell row={r} />
      </div>
      <div className="ml-[50px] flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Due row={r} now={now} />
        <span className="text-[13px] text-ink-secondary">Llegó {whenLabel(r.openedAt, now).replace(/^Hoy/, 'hoy').replace(/^Ayer/, 'ayer')}</span>
      </div>
    </li>
  )
}
