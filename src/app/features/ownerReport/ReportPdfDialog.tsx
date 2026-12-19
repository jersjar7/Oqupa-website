// REP-01 — «Informe en PDF» (concept web G19, w-an-ownerreport-pdf). One sent
// report as the designed A4 document: pick 7, 30 or 90 días, see its first
// page, DESCARGAR PDF or COMPARTIR (the device's own share sheet; a browser
// that cannot share files saves it instead). The server makes the PDF
// (`ownerReportPdf`); each period is asked for once while the window is open.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'
import { FOCUS_RING } from '@/app/components/ui/states'
import { pronoun, shortDay, TYPE_PLURAL } from '@/app/features/analytics/words'
import { downloadPdf, fetchOwnerReportPdf, sharePdf, type PdfResult } from './pdfService'
import PdfFirstPage from './PdfFirstPage'
import type { Period } from './sender'

const PERIODS: Period[] = [7, 30, 90]
const MASCULINE = new Set(['departamento', 'terreno', 'local', 'hospedaje', 'habitacion'])

type Loaded = Extract<PdfResult, { ok: true }>
type Slot = { status: 'loading' } | { status: 'error'; message: string } | ({ status: 'ready' } & Loaded)

/** «Los números y la línea por día, a qué hora la abren y desde dónde, y cómo está frente a casas parecidas.» */
export function carriesText(propertyType: string | null | undefined): string {
  const it = pronoun(propertyType)
  const plural = (propertyType && TYPE_PLURAL[propertyType]) || 'propiedades'
  const parecid = propertyType && MASCULINE.has(propertyType) ? 'parecidos' : 'parecidas'
  return `Los números y la línea por día, a qué hora ${it} abren y desde dónde, y cómo está frente a ${plural} ${parecid}.`
}

/** L112's phone sentence: «Lleva todo: los números y la línea por día, …». */
export function carriesSentence(propertyType: string | null | undefined): string {
  const t = carriesText(propertyType)
  return `Lleva todo: ${t.charAt(0).toLowerCase()}${t.slice(1)}`
}

export default function ReportPdfDialog({
  open, onClose, reportId, title, ownerName, propertyType, initialPeriod, say,
}: {
  open: boolean
  onClose: () => void
  reportId: string
  /** «Casa en Los Ejidos». */
  title: string
  ownerName: string | null
  propertyType: string | null
  initialPeriod: Period
  say: (t: { kind: 'done' | 'error'; message: string }) => void
}) {
  const [period, setPeriod] = useState<Period>(initialPeriod)
  const [slots, setSlots] = useState<Partial<Record<Period, Slot>>>({})
  const [busy, setBusy] = useState<'download' | 'share' | null>(null)
  const asked = useRef(new Set<Period>())

  const load = useCallback((p: Period, again = false) => {
    if (asked.current.has(p) && !again) return
    asked.current.add(p)
    setSlots((s) => ({ ...s, [p]: { status: 'loading' } }))
    void fetchOwnerReportPdf({ reportId, period: p }).then((r) => {
      setSlots((s) => ({ ...s, [p]: r.ok ? { status: 'ready', ...r } : { status: 'error', message: r.message } }))
    })
  }, [reportId])

  useEffect(() => {
    if (open) load(period)
  }, [open, period, load])

  const slot = slots[period]
  const ready = slot?.status === 'ready' ? slot : null
  const range = ready?.from && ready?.to ? `Del ${shortDay(ready.from)} al ${shortDay(ready.to)}. ` : ''

  const download = () => {
    if (!ready) return
    downloadPdf(ready.blob, ready.fileName)
    say({ kind: 'done', message: 'PDF descargado' })
  }
  const share = async () => {
    if (!ready || busy) return
    setBusy('share')
    try {
      const how = await sharePdf(ready.blob, ready.fileName, title)
      if (how === 'unsupported') {
        downloadPdf(ready.blob, ready.fileName)
        say({ kind: 'done', message: 'PDF descargado. Compártelo desde tus archivos.' })
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} ariaLabel="Informe en PDF" size="wide" dataAttributes={{ 'data-report-pdf': '' }}>
      {/* On a phone the window scrolls inside its panel, so the (x) stays on screen (as Compartir). */}
      <div className="-mx-6 max-h-[calc(100dvh-8rem)] overflow-y-auto px-6 lg:mx-0 lg:max-h-none lg:overflow-visible lg:px-0">
      {/* COV-07 (L112, m-w-ownerreport-pdf): on a phone the title comes first, then the page, then the
          rest. From 1024 px the page is the left pane and the title and the rest sit beside it, centred. */}
      <div className="flex flex-col gap-5 lg:-mb-6 lg:-ml-6 lg:-mt-[72px] lg:grid lg:grid-cols-[352px_minmax(0,1fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-0">
        <div className="min-w-0 lg:col-start-2 lg:row-start-2 lg:pl-[30px] lg:pr-1 lg:pt-7">
          <h2 className="pr-10 font-serif text-[28px] font-normal leading-tight text-ink">Informe en PDF</h2>
          <p className="mt-1 font-sans text-base text-ink-secondary">{ownerName ? `${title} · para ${ownerName}` : title}</p>
        </div>

        <div className="flex flex-col items-center gap-2.5 rounded-xl bg-surface-muted px-5 py-5 lg:col-start-1 lg:row-start-1 lg:row-end-5 lg:justify-center lg:rounded-none lg:rounded-l-2xl lg:px-[26px] lg:py-[26px]">
          <div className="hidden lg:block"><PdfFirstPage blob={ready?.blob ?? null} width={300} preparing={slot?.status === 'loading'} /></div>
          <div className="lg:hidden"><PdfFirstPage blob={ready?.blob ?? null} width={176} preparing={slot?.status === 'loading'} /></div>
          <p className="text-center font-sans text-[15px] leading-5 text-ink-secondary">
            3 páginas A4{ready?.brandName ? ` · con el nombre de ${ready.brandName}` : ''}
          </p>
        </div>

        <div className="flex min-w-0 flex-col lg:col-start-2 lg:row-start-3 lg:pb-7 lg:pl-[30px] lg:pr-1">
          <p id="report-pdf-period" className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary lg:mt-6">Periodo</p>
          <div role="radiogroup" aria-labelledby="report-pdf-period" className="mt-2 flex flex-wrap gap-2">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={period === p}
                onClick={() => setPeriod(p)}
                className={`${CHIP} ${FOCUS_RING} h-11 px-5 text-base ${period === p ? CHIP_ON : CHIP_IDLE}`}
              >
                {p} días
              </button>
            ))}
          </div>
          <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">
            {range}El PDF guarda los números de hoy. El enlace sigue al día.
          </p>

          <p className="mt-6 hidden font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary lg:block">Lleva</p>
          <p className="mt-1.5 hidden font-sans text-base leading-6 text-ink lg:block">{carriesText(propertyType)}</p>
          {/* L112: on a phone one sentence, no label. */}
          <p className="mt-2 font-sans text-base leading-6 text-ink lg:hidden">{carriesSentence(propertyType)}</p>

          {slot?.status === 'error' && (
            <p role="alert" className="mt-4 rounded-[12px] bg-red-soft px-4 py-3 font-sans text-[15px] leading-5 text-error-strong">
              {slot.message}{' '}
              <button type="button" onClick={() => load(period, true)} className={`cursor-pointer rounded font-medium underline underline-offset-2 ${FOCUS_RING}`}>
                Reintentar
              </button>
            </p>
          )}

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="main"
              className="w-full sm:flex-1"
              isLoading={slot?.status === 'loading'}
              disabled={slot?.status !== 'ready'}
              onClick={download}
            >
              {slot?.status !== 'loading' && <Download aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />}Descargar PDF
            </Button>
            <Button
              variant="outline"
              className="w-full sm:flex-1"
              disabled={slot?.status === 'error'}
              isLoading={busy === 'share' || slot?.status === 'loading'}
              onClick={() => void share()}
            >
              {slot?.status !== 'loading' && busy !== 'share' && <Share2 aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />}Compartir
            </Button>
          </div>
        </div>
      </div>
      </div>
    </Modal>
  )
}
