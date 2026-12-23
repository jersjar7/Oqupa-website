// «Reportar esta página» (concept w-x-storeabout, DISC-27: w-x-storereport and w-x-storereport-sent) — the
// window «¿Qué pasa con esta página?» with the page's name under it and «un toque envía el reporte», one row per
// reason, then «Reporte enviado». Write-only; one per device.
import { useState } from 'react'
import { ChevronRight, CircleCheck, Flag } from 'lucide-react'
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

export default function ReportPageButton({ pageKind, pageId, pageName = null }: { pageKind: 'inmobiliaria' | 'asesor'; pageId: string; /** «Sol del Norte», under the title. */ pageName?: string | null }) {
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
  const title = stage === 'sent' ? undefined : stage === 'failed' ? 'No se pudo enviar' : '¿Qué pasa con esta página?'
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
      <Modal isOpen={stage !== 'closed'} onClose={close} title={title} ariaLabel="Reporte enviado" placement="sheet">
        {(stage === 'choose' || stage === 'sending') && (
          <div className="-mt-2 flex flex-col">
            <p className="font-sans text-sm text-ink-secondary">{pageName ? `${pageName} · un toque envía el reporte` : 'Un toque envía el reporte'}</p>
            <div className="mt-4 rounded-2xl px-4 inset-ring-1 inset-ring-border">
            {PAGE_REPORT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                disabled={stage === 'sending'}
                onClick={() => void send(r)}
                className={`flex min-h-14 w-full cursor-pointer items-center gap-2 border-b border-border text-left font-sans text-base text-ink last:border-b-0 hover:bg-surface-muted disabled:opacity-50 ${FOCUS_RING}`}
              >
                <span className="grow">{r}</span>
                <ChevronRight aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" />
              </button>
            ))}
            </div>
            <Button variant="ghost" className="mt-2 w-full" onClick={close} disabled={stage === 'sending'}>Cancelar</Button>
          </div>
        )}
        {stage === 'sent' && (
          <div className="-mt-2 flex flex-col items-center gap-2 text-center">
            <span aria-hidden="true" className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-green-soft text-secondary"><CircleCheck className="h-9 w-9" strokeWidth={2} /></span>
            <h2 className="mt-1 font-serif text-[22px] font-normal leading-snug text-ink">Reporte enviado</h2>
            <p className="font-sans text-base text-ink-secondary">Gracias. El equipo de Oqupa revisará esta página.</p>
            <Button variant="outline" className="mt-3 w-full" onClick={close}>Entendido</Button>
          </div>
        )}
        {stage === 'failed' && (
          <div>
            <p className="font-sans text-base text-ink-secondary">No pudimos enviar tu reporte. Revisa tu conexión e inténtalo de nuevo.</p>
            <Button variant="outline" className="mt-4 w-full" onClick={close}>Entendido</Button>
          </div>
        )}
      </Modal>
    </>
  )
}
