// «Reportar esta página» (concept w-x-storeabout) — the same window as
// «Reportar anuncio», with reasons for a page. Write-only; one per device.
import { useState } from 'react'
import { Flag } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { PAGE_REPORT_REASONS, publicPagesService, type PageReportReason } from '../services/publicPagesService'

type Stage = 'closed' | 'choose' | 'sending' | 'sent' | 'failed'
const KEY = 'oqupa_reported_pages_v1'

function reported(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
function remember(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...reported(), id])].slice(-200)))
  } catch {
    // Blocked storage only keeps the action available.
  }
}

export default function ReportPageButton({ pageKind, pageId }: { pageKind: 'inmobiliaria' | 'asesor'; pageId: string }) {
  const tag = `${pageKind}:${pageId}`
  const [stage, setStage] = useState<Stage>('closed')
  const [done, setDone] = useState(() => reported().includes(tag))

  async function send(reason: PageReportReason) {
    setStage('sending')
    try {
      await publicPagesService.reportPage({ pageKind, pageId, reason })
      remember(tag)
      setStage('sent')
    } catch {
      setStage('failed')
    }
  }
  const close = () => {
    if (stage === 'sending') return
    if (stage === 'sent') setDone(true)
    setStage('closed')
  }

  if (done && stage === 'closed') {
    return <p className="inline-flex min-h-11 items-center font-sans text-sm text-ink-secondary">Ya reportaste esta página. Gracias.</p>
  }
  const title = stage === 'sent' ? 'Reporte enviado' : stage === 'failed' ? 'No se pudo enviar' : '¿Qué pasa con esta página?'
  return (
    <>
      <button
        type="button"
        onClick={() => setStage('choose')}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded font-sans text-sm text-ink-secondary hover:text-ink ${FOCUS_RING}`}
      >
        <Flag aria-hidden="true" className="h-4 w-4" />
        Reportar esta página
      </button>
      <Modal isOpen={stage !== 'closed'} onClose={close} title={title} placement="sheet">
        {(stage === 'choose' || stage === 'sending') && (
          <div className="flex flex-col">
            {PAGE_REPORT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                disabled={stage === 'sending'}
                onClick={() => void send(r)}
                className={`flex min-h-12 cursor-pointer items-center border-b border-border px-1 text-left font-sans text-base text-ink last:border-b-0 hover:bg-surface-muted disabled:opacity-50 ${FOCUS_RING}`}
              >
                {r}
              </button>
            ))}
          </div>
        )}
        {(stage === 'sent' || stage === 'failed') && (
          <div>
            <p className="font-sans text-base text-ink-secondary">
              {stage === 'sent'
                ? 'Gracias. El equipo de Oqupa revisará esta página.'
                : 'No pudimos enviar tu reporte. Revisa tu conexión e inténtalo de nuevo.'}
            </p>
            <Button variant="outline" className="mt-4 w-full" onClick={close}>Entendido</Button>
          </div>
        )}
      </Modal>
    </>
  )
}
