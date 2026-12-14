/**
 * NEG-06 (board w-an-empty) — while Analítica loads, its shape in grey: four
 * totals, the chart and the cards below. Never a number, never a spinner in
 * the middle of the page.
 */
export function Shape({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-[10px] bg-surface-strong ${className}`} />
}

export function CardShape({ className = '', body = 'h-[160px]' }: { className?: string; body?: string }) {
  return (
    <div aria-hidden="true" className={`min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light ${className}`}>
      <Shape className="h-4 w-44" />
      <Shape className={`mt-4 w-full ${body}`} />
    </div>
  )
}

export default function AnalyticsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8" data-testid="analytics-skeleton" role="status" aria-label="Cargando tu analítica">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Shape className="h-10 w-full max-w-[420px] rounded-full" />
        <Shape className="h-10 w-[220px] rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((k) => (
          <div key={k} aria-hidden="true" className="rounded-[20px] border border-border bg-white p-5 shadow-light">
            <Shape className="h-9 w-20" />
            <Shape className="mt-3 h-3.5 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <CardShape body="h-[220px]" />
        <CardShape body="h-[220px]" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <CardShape />
        <CardShape />
        <CardShape />
      </div>
    </div>
  )
}
