// ASI-04 (concept w-ai-report-ask): «Pedir un reporte» — what and from when,
// then ENVIAR A MI CHAT DE OQUPA or DESCARGAR PDF. Either way the report goes
// into his chat with la asistente in the app (the server posts it there).
// Only what she can build today: his day, or his last 7 days. On a computer
// the right side shows that the same is asked in the app chat.
import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Sparkles } from 'lucide-react'
import { Button, ChoiceGroup, Modal } from '@/app/components/ui'
import { askReport, newAskId, type Period, type Report } from '../reportesService'
import { COPY, PERIOD_CHOICES } from '../reportesWords'
import { openPdf } from '../openPdf'

interface Props {
  open: boolean
  uid: string
  onClose: () => void
  /**
   * Asked: the report, and how it went — into the chat, downloaded, made but
   * its PDF did not open, or its PDF waits for a tap (the browser blocked the tab).
   */
  onDone: (report: Report, how: 'chat' | 'pdf' | 'pdf_failed' | { tap: string }) => void
}

type Busy = null | 'chat' | 'pdf'

export default function AskReportDialog({ open, uid, onClose, onDone }: Props) {
  const [period, setPeriod] = useState<Period>('week')
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  // One ask = one id, kept across retries (a lost answer never makes two
  // reports); a new choice is a new ask.
  const ask = useRef<{ for: Period; id: string } | null>(null)
  useEffect(() => {
    if (open) return
    setBusy(null)
    setError(null)
    ask.current = null
  }, [open])

  const idFor = (p: Period) => {
    if (ask.current?.for !== p) ask.current = { for: p, id: newAskId() }
    return ask.current.id
  }

  const go = async (how: 'chat' | 'pdf') => {
    if (busy) return
    setBusy(how)
    setError(null)
    const messageId = idFor(period)
    if (how === 'pdf') {
      let made: Report | null = null
      const out = await openPdf(uid, async () => {
        const r = await askReport(uid, period, messageId)
        if (!r.ok) return r
        made = r.report
        return { ok: true as const, reportId: r.report.id }
      })
      setBusy(null)
      if (made) {
        ask.current = null
        onDone(made, !out.ok ? 'pdf_failed' : out.blocked ? { tap: out.blocked } : 'pdf')
      }
      if (!out.ok && !made) setError(out.message)
      return
    }
    const r = await askReport(uid, period, messageId)
    setBusy(null)
    if (!r.ok) {
      setError(r.message)
      return
    }
    ask.current = null
    onDone(r.report, 'chat')
  }

  return (
    <Modal isOpen={open} onClose={() => { if (!busy) onClose() }} title={COPY.askTitle} placement="sheet" size="wide">
      <div className="flex flex-col gap-6 md:flex-row md:gap-8">
        <div className="min-w-0 flex-1">
          <p aria-hidden="true" className="font-sans text-sm font-medium uppercase tracking-[1px] text-ink-secondary">{COPY.what}</p>
          <ChoiceGroup
            label={COPY.what}
            className="mt-2 [&>*]:max-w-none"
            options={PERIOD_CHOICES}
            value={period}
            onChange={(p) => { if (!busy) { setPeriod(p); setError(null) } }}
          />
          {error && <p role="alert" className="mt-3 text-[15px] leading-5 text-error-strong">{error}</p>}
          <div className="mt-6 flex flex-col gap-3">
            <Button variant="main" className="w-full" isLoading={busy === 'chat'} disabled={busy === 'pdf'} onClick={() => void go('chat')}>
              <Sparkles className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              {COPY.sendToChat}
            </Button>
            <Button variant="outline" className="w-full" isLoading={busy === 'pdf'} disabled={busy === 'chat'} onClick={() => void go('pdf')}>
              <Download className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              {COPY.download}
            </Button>
          </div>
          <p className="mt-4 text-[15px] leading-5 text-ink-secondary md:hidden">{COPY.alsoInChatLine}</p>
        </div>
        {/* On a computer: the same ask in the app chat (concept w-ai-report-ask, right panel). */}
        <div aria-hidden="true" className="hidden w-[300px] shrink-0 flex-col rounded-chip bg-cream p-5 md:flex">
          <p className="font-sans text-sm font-medium uppercase tracking-[1px] text-ink-secondary">{COPY.alsoInChat}</p>
          <div className="mt-4 self-end rounded-[16px_4px_16px_16px] bg-white px-3.5 py-2.5 text-[15px] leading-5 text-ink inset-ring-[1.5px] inset-ring-secondary">
            {COPY.chatExample}
          </div>
          <p className="mt-4 flex items-center gap-1 font-sans text-xs font-medium uppercase tracking-[0.4px] text-green-d">
            <Sparkles className="h-3 w-3" strokeWidth={2.2} /> Asistente
          </p>
          <div className="mt-1 rounded-[4px_16px_16px_16px] bg-green-soft px-3 py-2.5 text-[15px] leading-5 text-ink">
            <span className="mb-2 flex items-center gap-2.5 rounded-[10px] bg-white px-2.5 py-2">
              <FileText className="h-6 w-6 shrink-0 text-secondary" strokeWidth={1.6} />
              <span className="min-w-0">
                <span className="block font-medium">Reporte de la semana.pdf</span>
                <span className="block text-xs text-ink-secondary">1 página</span>
              </span>
            </span>
            {COPY.chatExampleReply}
          </div>
        </div>
      </div>
    </Modal>
  )
}
