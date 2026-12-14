// ASI-04 (concept w-ai-report): one report, as its PDF draws it — the date as
// a green label, the title in Roboto Serif, her greeting, her lines as rows
// with a hairline between them, and who made it. PDF opens its PDF.
import { useId } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/app/components/ui'
import type { Report } from '../reportesService'
import { COPY, greetingSentence } from '../reportesWords'

interface Props {
  report: Report
  onPdf: () => void
  pdfBusy: boolean
}

export default function ReportView({ report, onPdf, pdfBusy }: Props) {
  const titleId = useId()
  return (
    <article aria-labelledby={titleId} className="rounded-card bg-white p-5 shadow-card sm:px-7 sm:py-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {report.dateLine && (
            <p className="font-sans text-[13px] font-medium uppercase tracking-[1px] text-secondary">{report.dateLine}</p>
          )}
          <h2 id={titleId} className="mt-1 font-serif text-[22px] font-normal leading-7 text-ink">{report.title}</h2>
        </div>
        <Button variant="outline" size="sm" className="shrink-0 px-4" isLoading={pdfBusy} onClick={onPdf} aria-label={`${COPY.pdf} de ${report.title}${report.dateLine ? `, ${report.dateLine}` : ''}`}>
          <Download className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          {COPY.pdf}
        </Button>
      </div>
      {greetingSentence(report.greeting) && <p className="mt-3 text-[15px] leading-6 text-ink-secondary">{greetingSentence(report.greeting)}</p>}
      <ul className="mt-4 border-t border-border">
        {report.lines.map((line, i) => (
          // Her lines can repeat word for word; the index keeps each row.
          <li key={i} className="flex gap-3 border-b border-border py-3 text-base leading-6 text-ink">
            <span aria-hidden="true" className="mt-[9px] size-1.5 shrink-0 rounded-full bg-secondary" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{line}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 font-serif text-[13px] font-light italic leading-5 text-ink-secondary">{COPY.footer}</p>
    </article>
  )
}
