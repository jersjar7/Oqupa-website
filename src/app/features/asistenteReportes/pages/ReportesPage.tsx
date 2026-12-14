// ASI-04 — Reportes on oqupa.com (concepts w-ai-report, w-ai-report-ask,
// w-ai-report-pdf): la asistente's reports, newest first, today's open; on a
// computer the list sits left of the report, on a phone the report comes
// first and the other days below it. «Pedir un reporte» asks for one now.
// Behind the `asistente` server switch; the server checks her plan and that
// the reports are his.
import { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { FileText, Plus } from 'lucide-react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useAuthStore } from '@/stores/authStore'
import { Button, EmptyState, PageSkeleton, ToastProvider, useToast } from '@/app/components/ui'
import { useToastLift } from '@/app/components/ui/Toast'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { FOCUS_RING } from '@/app/components/ui/states'
import { listReports, PDF_ERROR, type Report, type ReportList } from '../reportesService'
import { ASISTENTE_SWITCH, COPY, emptyLine, listRow, morningLine } from '../reportesWords'
import ReportView from '../components/ReportView'
import AskReportDialog from '../components/AskReportDialog'
import { openPdf } from '../openPdf'
import AsistenteTabs, { TABS_TITLE } from '@/app/features/asistenteMine/components/AsistenteTabs'

const PAGE = 'w-full max-w-[1120px] px-4 py-6 sm:px-6'

export default function ReportesPage() {
  const on = useCapabilitySwitchState(ASISTENTE_SWITCH)
  // For asesores, as the nav and the app's «Tu asistente» (hostile review r1).
  const asesor = useAuthStore((s) => !!s.user?.isVerifiedRealtor)
  if (on === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (!on || !asesor) return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <Reportes />
    </ToastProvider>
  )
}

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; retry: boolean }
  | { kind: 'ready'; list: ReportList }

function Reportes() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const toast = useToast()
  const navigate = useNavigate()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [selected, setSelected] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  // The report whose PDF is opening (one at a time).
  const [pdfBusy, setPdfBusy] = useState<string | null>(null)
  const now = Date.now()
  // On a phone the toast sits above the bottom tabs.
  useToastLift(useIsDesktop() ? 0 : 64)

  const time = load.kind === 'ready' ? load.list.morningTime : null
  // ASI-12: the section's name above its two tabs (Mi asistente · Reportes).
  useSetPageMeta({ title: TABS_TITLE, subtitle: load.kind === 'ready' && !load.list.notSetUp ? morningLine(time) : undefined })

  const read = useCallback(async () => {
    if (!uid) return
    setLoad({ kind: 'loading' })
    const out = await listReports(uid)
    if (!out.ok) {
      setLoad({ kind: 'error', message: out.message, retry: out.code === 'error' })
      return
    }
    setLoad({ kind: 'ready', list: out.list })
    setSelected(out.list.reports[0]?.id ?? null)
  }, [uid])
  useEffect(() => { void read() }, [read])

  if (!uid || load.kind === 'loading') return <div className={PAGE}><AsistenteTabs className="mb-5" /><PageSkeleton rows={3} /></div>
  if (load.kind === 'error') {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" />
        <EmptyState
          className="py-16"
          tone="muted"
          icon={<FileText className="h-[26px] w-[26px]" strokeWidth={2} />}
          title={load.message}
          action={load.retry ? { label: COPY.retry, variant: 'outline', onClick: () => void read() } : undefined}
        />
      </div>
    )
  }
  const { list } = load
  if (list.notSetUp) {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" />
        <EmptyState className="py-16" icon={<FileText className="h-[26px] w-[26px]" strokeWidth={2} />} title={COPY.notSetUpTitle} line={COPY.notSetUpLine}
          action={{ label: COPY.setUp, onClick: () => navigate('/app/asistente/configurar') }} />
      </div>
    )
  }

  const tapToOpen = (url: string) => toast.show({ kind: 'done', message: COPY.pdfReadyToast, action: { label: COPY.openPdf, onClick: () => { window.open(url, '_blank', 'noopener') } } })

  const onAsked = (report: Report, how: 'chat' | 'pdf' | 'pdf_failed' | { tap: string }) => {
    setAsking(false)
    setLoad((l) => (l.kind === 'ready'
      ? { kind: 'ready', list: { ...l.list, reports: [report, ...l.list.reports.filter((r) => r.id !== report.id)] } }
      : l))
    setSelected(report.id)
    if (how === 'pdf_failed') toast.show({ kind: 'error', message: PDF_ERROR })
    else if (typeof how === 'object') tapToOpen(how.tap)
    else toast.show({ kind: 'done', message: COPY.sentToast })
  }

  const pdfOf = async (report: Report) => {
    if (pdfBusy) return
    setPdfBusy(report.id)
    const out = await openPdf(uid, async () => ({ ok: true as const, reportId: report.id }))
    setPdfBusy(null)
    if (!out.ok) toast.show({ kind: 'error', message: out.message })
    else if (out.blocked) tapToOpen(out.blocked)
  }

  const dialog = <AskReportDialog open={asking} uid={uid} onClose={() => setAsking(false)} onDone={onAsked} />
  const askButton = (className: string) => (
    <Button variant="outline" size="sm" className={className} onClick={() => setAsking(true)}>
      <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
      {COPY.ask}
    </Button>
  )

  if (!list.reports.length) {
    return (
      <div className={PAGE}>
        <AsistenteTabs className="mb-5" />
        <EmptyState
          className="py-16"
          icon={<FileText className="h-[26px] w-[26px]" strokeWidth={2} />}
          title={COPY.emptyTitle}
          line={emptyLine(time)}
          action={{ label: COPY.ask, variant: 'outline', onClick: () => setAsking(true), icon: <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" /> }}
        />
        {dialog}
      </div>
    )
  }

  const current = list.reports.find((r) => r.id === selected) ?? list.reports[0]!
  return (
    <div className={PAGE}>
      <AsistenteTabs className="mb-5" />
      {/* Phone and tablet: the ask first, then the report, then the other days. */}
      <div className="mb-4 lg:hidden">{askButton('w-full')}</div>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="order-2 rounded-card bg-white p-2.5 shadow-card lg:order-1">
          <ul aria-label={COPY.listLabel} className="flex flex-col gap-0.5">
            {list.reports.map((r) => {
              const row = listRow(r, now)
              const on = r.id === current.id
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => setSelected(r.id)}
                    className={`flex w-full items-center gap-3 rounded-chip px-3 py-2.5 text-left transition-colors ${on ? 'bg-green-soft' : 'hover:bg-surface-muted'} ${FOCUS_RING}`}
                  >
                    <FileText className={`h-5 w-5 shrink-0 ${on ? 'text-green-d' : 'text-ink-secondary'}`} strokeWidth={1.8} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-sans text-[15px] font-medium leading-5 text-ink">{row.label}</span>
                      <span className="block truncate text-[13px] leading-5 text-ink-secondary">{row.sub}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="mt-2.5 hidden lg:block">{askButton('w-full')}</div>
        </div>
        <div className="order-1 min-w-0 lg:order-2">
          <ReportView report={current} pdfBusy={pdfBusy === current.id} onPdf={() => void pdfOf(current)} />
        </div>
      </div>
      {dialog}
    </div>
  )
}
