// PUB-14 — the table's loading look, kept apart so the page can show it before the table's code arrives.
/** Four grey rows shaped like real ones, while the listings load. */
export default function OwnerTableSkeleton() {
  return (
    <div className="mt-6 flex flex-col gap-3" aria-hidden="true" data-testid="owner-table-skeleton">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex h-[78px] items-center gap-3 rounded-card bg-white px-3 shadow-card">
          <span className="h-[54px] w-[72px] shrink-0 rounded-[10px] bg-surface-strong" />
          <span className="flex w-40 flex-col gap-1.5">
            <span className="h-3 w-[80%] rounded-md bg-surface-strong" />
            <span className="h-2.5 w-[55%] rounded-md bg-surface-strong opacity-60" />
          </span>
        </div>
      ))}
    </div>
  )
}
