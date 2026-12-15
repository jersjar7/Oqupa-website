import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileClock } from 'lucide-react'
import { Avatar, Button } from '@/app/components/ui'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { canAccess } from '@/app/features/access/people'
import { useAuthStore } from '@/stores/authStore'
import { OpsError } from '../opsApi'
import { areaLabel, type TeamArea } from '../opsWords'
import { downloadCsv, registroApi, type RegistroEntry, type RegistroList } from '../registro/registroApi'
import { aboutWord, decisionWord, periodOf, PERIODS, whenWord, type PeriodDays } from '../registro/registroWords'
import { stateOfError, type AreaState } from '../useOpsQueues'
import { nameOf, NoAccess, Panel, ServerError, SignInAgain, ToolsOff } from '../components/QueueStates'
import { OpsMenuChip } from '../components/OpsMenuChip'
import { AuditNote, TeamHomeTabs } from '../components/TeamHomeBits'

/**
 * PUB-32 — the Registro (concept M19, w-ops-log): every decision someone on
 * the team took in the team tools, written by the server alone inside the
 * decision itself (TEAM-08, spec 17 §12) — who, when, what and about which
 * case; never a document, a name of the person decided about or a message.
 * Supervisión only: the route's guard keeps the page out of everyone else's
 * way, and getOpsRegistro checks the area again on the server and logs each
 * reading and each export before answering. The export is the whole period
 * as the server wrote it (CSV, formula characters defused there).
 */
export default function RegistroPage() {
  return (
    <ToastProvider>
      <Registro />
    </ToastProvider>
  )
}

type LoadState = { status: 'ok'; data: RegistroList } | Exclude<AreaState, { status: 'ok' }>
const ALL = '*'

function Registro() {
  const [now] = useState(() => Date.now())
  useSetPageMeta({ title: 'Registro', subtitle: 'Quién decidió qué, y sobre qué caso' })
  const toast = useToast()
  const { user } = useAuthStore()
  const [days, setDays] = useState<PeriodDays>(14)
  const [area, setArea] = useState<string>(ALL)
  const [person, setPerson] = useState<string>(ALL)
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [exporting, setExporting] = useState(false)
  const seq = useRef(0)
  const period = useMemo(() => periodOf(days, now), [days, now])

  const load = useCallback(async () => {
    const run = (seq.current += 1)
    setState({ status: 'loading' })
    let next: LoadState
    try {
      next = { status: 'ok', data: await registroApi.list(period.from, period.to) }
    } catch (err) {
      next = stateOfError(err) as LoadState
    }
    if (run === seq.current) setState(next)
  }, [period])

  useEffect(() => { void load() }, [load])

  const exportCsv = async () => {
    setExporting(true)
    try {
      const out = await registroApi.exportCsv(period.from, period.to)
      if (out.status === 'refused') {
        toast.show({ kind: 'error', message: out.refusal?.message || 'Ese periodo es muy largo. Elige uno más corto.' })
      } else {
        downloadCsv(out.filename, out.csv)
        toast.show({ kind: 'done', message: out.count === 1 ? 'Exportamos 1 decisión.' : `Exportamos ${out.count} decisiones.` })
      }
    } catch (err) {
      toast.show({ kind: 'error', message: err instanceof OpsError ? err.message : 'No pudimos exportar el Registro.' })
    } finally {
      setExporting(false)
    }
  }

  if (state.status === 'denied') return <Page><Panel><NoAccess /></Panel></Page>
  if (state.status === 'off') return <Page><Panel><ToolsOff /></Panel></Page>
  if (state.status === 'signin') return <Page><Panel><SignInAgain /></Panel></Page>
  if (state.status === 'error') return <Page><Panel><ServerError onRetry={() => void load()} /></Panel></Page>

  const all = state.status === 'ok' ? state.data.rows : []
  const areas = [...new Set(all.map((r) => r.area).filter((a): a is string => !!a))]
  const people = [...new Set(all.map((r) => r.by).filter((b): b is string => !!b))]
  const rows = all.filter((r) => (area === ALL || r.area === area) && (person === ALL || r.by === person))
  const loading = state.status === 'loading'
  // The page is Supervisión's; the button follows the same list (the server is the lock).
  const mayExport = canAccess(user?.email, 'supervision')

  return (
    <Page>
      <div className="mb-4 grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <OpsMenuChip label="Área" value={area} onChange={setArea}
          options={[{ value: ALL, label: 'Todas las áreas' }, ...areas.map((a) => ({ value: a, label: areaName(a) }))]} />
        <OpsMenuChip label="Persona" value={person} onChange={setPerson}
          options={[{ value: ALL, label: 'Todas las personas' }, ...people.map((p) => ({ value: p, label: nameOf(p) }))]} />
        <OpsMenuChip label="Periodo" value={days} onChange={(d) => { setDays(d); setArea(ALL); setPerson(ALL) }}
          options={PERIODS.map((p) => ({ value: p.days, label: p.label }))} />
        {mayExport && (
          <Button variant="outline" size="sm" className="h-10! justify-self-end sm:ml-auto" isLoading={exporting} onClick={() => void exportCsv()}>
            <Download aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
            Exportar
          </Button>
        )}
      </div>

      <Panel className="p-0! sm:p-0!">
        {loading ? (
          <ul aria-hidden="true" className="divide-y divide-border px-5">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex items-center gap-3 py-4">
                <span className="h-4 w-20 rounded bg-surface-strong" />
                <span className="h-4 flex-1 rounded bg-surface-muted" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">
              <FileClock className="h-6 w-6" strokeWidth={2} />
            </span>
            <h2 className="font-sans text-base font-medium text-ink">Ninguna decisión en este periodo</h2>
            <p className="max-w-[420px] text-[14.5px] leading-5 text-ink-secondary">Cada decisión del equipo aparece aquí sola.</p>
          </div>
        ) : (
          <>
            {/* Computer: one table, as the concept draws it. */}
            <table className="hidden w-full table-fixed text-left lg:table">
              <caption className="sr-only">Decisiones del equipo, la más reciente arriba</caption>
              <thead>
                <tr className="border-b border-border">
                  {['Cuándo', 'Quién', 'Qué', 'Sobre'].map((h, i) => (
                    <th key={h} scope="col" className={`px-3 py-3 font-sans text-[12px] font-medium uppercase tracking-[0.6px] text-ink-secondary first:pl-5 last:pr-5 ${COL[i]}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.id} className="align-middle">
                    <td className="py-3 pr-3 pl-5 text-[14px] whitespace-nowrap text-ink-secondary [font-variant-numeric:lining-nums_tabular-nums]">{whenWord(r.at)}</td>
                    <td className="px-3 py-3"><Who entry={r} /></td>
                    <td className="px-3 py-3 text-[14px] leading-5 text-ink">{decisionWord(r)}</td>
                    <td className="py-3 pr-5 pl-3 text-[14px] leading-5 text-ink-secondary [overflow-wrap:anywhere]">{aboutWord(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Phone and tablet: one entry per line. */}
            <ul className="divide-y divide-border lg:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-col gap-1.5 px-4 py-3.5 sm:px-5">
                  <div className="flex items-center justify-between gap-3">
                    <Who entry={r} />
                    <span className="shrink-0 text-[13px] text-ink-secondary [font-variant-numeric:lining-nums_tabular-nums]">{whenWord(r.at)}</span>
                  </div>
                  <p className="text-[14.5px] leading-5 text-ink">{decisionWord(r)}</p>
                  <p className="text-[13.5px] leading-5 text-ink-secondary [overflow-wrap:anywhere]">{aboutWord(r)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
        {state.status === 'ok' && state.data.truncated && (
          <p className="border-t border-border px-5 py-3 text-sm text-ink-secondary">Se muestran las 200 más recientes. Exporta el periodo para verlas todas.</p>
        )}
      </Panel>

      <p className="mt-4 max-w-[720px] text-[14px] leading-5 text-ink-secondary">
        Lo escribe solo el servidor; nadie puede editarlo ni borrarlo. Se guarda 2 años. Lo abren y exportan solo quienes tienen Supervisión; exportar baja el periodo completo. Nunca guarda fotos, documentos ni el texto de los mensajes.
      </p>
      <AuditNote />
    </Page>
  )
}

const COL = ['w-[130px]', 'w-[18%]', '', 'w-[38%]']

function areaName(a: string): string {
  try {
    return areaLabel(a as TeamArea) || a
  } catch {
    return a
  }
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TeamHomeTabs />
      {children}
    </div>
  )
}

function Who({ entry }: { entry: RegistroEntry }) {
  const name = nameOf(entry.by)
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={name} size={30} />
      <span className="truncate text-[14px] text-ink">{name}</span>
    </span>
  )
}
