/** A green count pill (new opportunities, new leads). Hidden at 0. */
export default function CountBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-[22px] min-w-[22px] rounded-full bg-secondary px-1.5 text-center font-sans text-sm font-bold leading-[22px] text-white ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}
