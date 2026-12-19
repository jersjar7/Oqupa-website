// REP-01 — the first page of the report's PDF, drawn small (concept G19's
// left pane). pdf.js is loaded only here, when the window opens, so no other
// page pays for it. While it draws, and if it cannot, the paper stays blank.
import { useEffect, useRef, useState } from 'react'
import { InlineSpinner } from '@/app/components/ui/states'

/**
 * `preparing` (COV-07, concept G24 / L113): while the server makes the PDF the
 * paper shows the grey shape of a page and «Preparando tu informe…».
 */
export default function PdfFirstPage({ blob, width, preparing = false }: { blob: Blob | null; width: number; preparing?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [drawn, setDrawn] = useState(false)
  const height = Math.round(width * (841.89 / 595.28))

  useEffect(() => {
    setDrawn(false)
    if (!blob) return
    let live = true
    let destroy: (() => void) | null = null
    ;(async () => {
      try {
        const [pdfjs, worker] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        ])
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default
        const data = new Uint8Array(await blob.arrayBuffer())
        const task = pdfjs.getDocument({ data, isEvalSupported: false })
        destroy = () => { void task.destroy() }
        const doc = await task.promise
        const page = await doc.getPage(1)
        const canvas = canvasRef.current
        if (!live || !canvas) return
        const scale = (width * (window.devicePixelRatio || 1)) / page.getViewport({ scale: 1 }).width
        const viewport = page.getViewport({ scale })
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        await page.render({ canvasContext: ctx, viewport }).promise
        if (live) setDrawn(true)
      } catch {
        if (live) setDrawn(false)
      }
    })()
    return () => {
      live = false
      destroy?.()
    }
  }, [blob, width])

  return (
    <div
      data-testid="report-pdf-page"
      data-drawn={drawn ? '' : undefined}
      className="relative shrink-0 overflow-hidden bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08),0_6px_18px_rgba(0,0,0,0.10)]"
      style={{ width, height }}
    >
      <canvas ref={canvasRef} aria-hidden="true" className={`h-full w-full ${drawn ? '' : 'invisible'}`} />
      {preparing && !drawn && (
        <div className="absolute inset-0 flex flex-col" style={{ padding: `${Math.round(width * 0.11)}px ${Math.round(width * 0.09)}px` }}>
          <div aria-hidden="true" className="flex flex-col" style={{ gap: Math.max(6, Math.round(width * 0.05)) }}>
            <span data-skeleton="" className="block w-[40%] rounded-full bg-surface-strong" style={{ height: Math.max(4, Math.round(width * 0.03)) }} />
            <span data-skeleton="" className="block w-[70%] rounded-full bg-surface-strong" style={{ height: Math.max(5, Math.round(width * 0.04)) }} />
            <span data-skeleton="" className="block w-full rounded-[3px] bg-surface-strong" style={{ height: Math.round(width * 0.32) }} />
            <span data-skeleton="" className="block w-full rounded-full bg-surface-strong" style={{ height: Math.max(3, Math.round(width * 0.02)) }} />
            <span data-skeleton="" className="-mt-1 block w-[85%] rounded-full bg-surface-strong" style={{ height: Math.max(3, Math.round(width * 0.02)) }} />
            <span data-skeleton="" className="block w-full rounded-[3px] bg-surface-strong" style={{ height: Math.round(width * 0.24) }} />
          </div>
          <div role="status" className="mt-auto flex items-center justify-center gap-2 font-sans font-medium text-ink-secondary" style={{ fontSize: width >= 240 ? 15 : 13 }}>
            <InlineSpinner size={width >= 240 ? 16 : 14} />
            <span className="whitespace-nowrap">Preparando tu informe…</span>
          </div>
        </div>
      )}
    </div>
  )
}
